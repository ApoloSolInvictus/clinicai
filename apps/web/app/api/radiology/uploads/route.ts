import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import type { PatientReport } from "@/lib/data";
import { addEvent, getState, getStateForAccess, hydrateState, persistState } from "@/lib/data";
import type { AuthenticatedUser } from "@/lib/firebase-admin";
import { canAccessClinic, getAdminFirestore, getAdminStorageBucket, requireAuthenticatedUser } from "@/lib/firebase-admin";

export const runtime = "nodejs";
export const maxDuration = 60;

type UploadedRadiologyFile = {
  name: string;
  url: string;
  path: string;
  contentType: "image/jpeg" | "application/pdf";
  size: number;
};

const acceptedTypes = new Map([
  ["image/jpeg", "jpg"],
  ["application/pdf", "pdf"]
]);

const uploadedFileSchema = z.object({
  name: z.string().min(1).max(260),
  url: z.string().url().refine((value) => value.startsWith("https://"), "URL HTTPS requerida."),
  path: z.string().min(1).max(1200),
  contentType: z.enum(["image/jpeg", "application/pdf"]),
  size: z.number().int().nonnegative()
});

const attachUploadSchema = z.object({
  clinicId: z.string().min(1),
  patientId: z.string().min(1),
  reportId: z.string().min(1).optional(),
  uploaded: z.array(uploadedFileSchema).min(1).max(8)
});

const inlineUploadSchema = z.object({
  clinicId: z.string().min(1),
  patientId: z.string().min(1),
  reportId: z.string().min(1).optional(),
  inlineFiles: z
    .array(
      z.object({
        name: z.string().min(1).max(260),
        contentType: z.enum(["image/jpeg", "application/pdf"]),
        size: z.number().int().nonnegative(),
        dataBase64: z.string().min(1)
      })
    )
    .min(1)
    .max(8)
});

function getUploadLimitBytes() {
  const configured = Number(process.env.RADIOLOGY_UPLOAD_MAX_FILE_MB ?? 8);
  const megabytes = Number.isFinite(configured) && configured > 0 ? configured : 8;
  return megabytes * 1024 * 1024;
}

function getInlineUploadLimitBytes() {
  const configured = Number(process.env.RADIOLOGY_INLINE_UPLOAD_MAX_MB ?? 0.5);
  const megabytes = Number.isFinite(configured) && configured > 0 ? configured : 0.5;
  return megabytes * 1024 * 1024;
}

function radiologyFileCollectionName() {
  return process.env.OPENCLINIC_RADIOLOGY_FILE_COLLECTION || "openclinic-radiology-files";
}

function getPublicOrigin(request: Request) {
  const url = new URL(request.url);
  const forwardedHost = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  const forwardedProto = request.headers.get("x-forwarded-proto") ?? url.protocol.replace(":", "") ?? "https";
  return forwardedHost ? `${forwardedProto}://${forwardedHost}` : url.origin;
}

function getFormString(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function isUploadFile(value: FormDataEntryValue): value is File {
  return typeof value === "object" && value !== null && "arrayBuffer" in value && "name" in value && "size" in value;
}

function sanitizeFilename(name: string) {
  const normalized = name.normalize("NFKD").replace(/[\u0300-\u036f]/g, "");
  const safe = normalized.replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "");
  return safe || "radiology-file";
}

function getContentType(file: File) {
  if (acceptedTypes.has(file.type)) return file.type;
  const lowerName = file.name.toLowerCase();
  if (lowerName.endsWith(".jpg") || lowerName.endsWith(".jpeg")) return "image/jpeg";
  if (lowerName.endsWith(".pdf")) return "application/pdf";
  return file.type || "application/octet-stream";
}

function buildDownloadUrl(bucketName: string, path: string, token: string) {
  return `https://firebasestorage.googleapis.com/v0/b/${encodeURIComponent(bucketName)}/o/${encodeURIComponent(path)}?alt=media&token=${token}`;
}

function createRadiologyReport(patient: ReturnType<typeof getState>["patients"][number]): PatientReport {
  return {
    id: `rep-${Date.now()}-${Math.random().toString(16).slice(2)}`,
    title: "Reporte radiologico",
    type: "imagen",
    status: "pendiente-aprobacion",
    doctorName: patient.assignedDoctor || "Medico pendiente",
    createdAt: new Date().toISOString(),
    summary: "Adjuntos de radiologia cargados; pendiente de analisis IA y revision medica.",
    prescription: "",
    nextAppointment: patient.nextAppointment,
    medicalImages: [],
    signedByDoctor: "",
    deliveryChannels: patient.communication.whatsapp ? ["email", "whatsapp"] : ["email"]
  };
}

type ServerRadiologyFile = {
  name: string;
  contentType: UploadedRadiologyFile["contentType"];
  size: number;
  buffer: Buffer;
};

async function saveServerFilesToStorage(input: {
  clinicId: string;
  patientId: string;
  reportId?: string;
  files: ServerRadiologyFile[];
}) {
  await hydrateState();
  const state = getState();
  const patient = state.patients.find((item) => item.id === input.patientId && item.clinicId === input.clinicId);
  if (!patient) {
    return { ok: false as const, response: NextResponse.json({ error: "No se encontro el paciente para esta clinica." }, { status: 404 }) };
  }

  const shouldAttachToReport = input.reportId && !input.reportId.startsWith("__");
  const report = shouldAttachToReport ? patient.reports.find((item) => item.id === input.reportId) : undefined;
  if (shouldAttachToReport && !report) {
    return { ok: false as const, response: NextResponse.json({ error: "No se encontro el reporte medico indicado para este paciente." }, { status: 404 }) };
  }

  const uploaded: UploadedRadiologyFile[] = [];

  try {
    const bucket = await getAdminStorageBucket();
    const timestamp = Date.now();

    for (const file of input.files) {
      const extension = acceptedTypes.get(file.contentType) ?? "bin";
      const token = randomUUID();
      const filename = sanitizeFilename(file.name);
      const storagePath = [
        "openclinic",
        input.clinicId,
        "patients",
        input.patientId,
        "reports",
        report?.id ?? "draft",
        "radiology",
        `${timestamp}-${randomUUID().slice(0, 8)}-${filename.endsWith(`.${extension}`) ? filename : `${filename}.${extension}`}`
      ].join("/");

      const storageFile = bucket.file(storagePath);
      await storageFile.save(file.buffer, {
        resumable: false,
        metadata: {
          contentType: file.contentType,
          cacheControl: "private, max-age=0, no-transform",
          metadata: {
            firebaseStorageDownloadTokens: token,
            originalName: file.name,
            clinicId: input.clinicId,
            patientId: input.patientId,
            reportId: report?.id ?? ""
          }
        }
      });

      uploaded.push({
        name: file.name,
        url: buildDownloadUrl(bucket.name, storagePath, token),
        path: storagePath,
        contentType: file.contentType,
        size: file.size
      });
    }
  } catch (error) {
    return {
      ok: false as const,
      response: NextResponse.json(
        {
          error: error instanceof Error ? error.message : "No se pudieron guardar los archivos en Firebase Storage.",
          hint: "Confirma FIREBASE_STORAGE_BUCKET/NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET en Vercel y que el service account tenga permisos de Storage."
        },
        { status: 502 }
      )
    };
  }

  return { ok: true as const, uploaded };
}

async function saveInlineFilesToFirestore(input: {
  clinicId: string;
  patientId: string;
  reportId?: string;
  files: ServerRadiologyFile[];
  origin: string;
}) {
  await hydrateState();
  const state = getState();
  const patient = state.patients.find((item) => item.id === input.patientId && item.clinicId === input.clinicId);
  if (!patient) {
    return { ok: false as const, response: NextResponse.json({ error: "No se encontro el paciente para esta clinica." }, { status: 404 }) };
  }

  const shouldAttachToReport = input.reportId && !input.reportId.startsWith("__");
  const report = shouldAttachToReport ? patient.reports.find((item) => item.id === input.reportId) : undefined;
  if (shouldAttachToReport && !report) {
    return { ok: false as const, response: NextResponse.json({ error: "No se encontro el reporte medico indicado para este paciente." }, { status: 404 }) };
  }

  try {
    const firestore = await getAdminFirestore();
    const collection = firestore.collection(radiologyFileCollectionName());
    const uploaded: UploadedRadiologyFile[] = [];
    const createdAt = new Date().toISOString();

    for (const file of input.files) {
      const fileId = `rad-${Date.now()}-${randomUUID().slice(0, 12)}`;
      const token = randomUUID();
      const path = `${radiologyFileCollectionName()}/${fileId}`;
      await collection.doc(fileId).set({
        clinicId: input.clinicId,
        patientId: input.patientId,
        reportId: report?.id ?? "",
        name: file.name,
        contentType: file.contentType,
        size: file.size,
        token,
        dataBase64: file.buffer.toString("base64"),
        createdAt
      });

      uploaded.push({
        name: file.name,
        url: `${input.origin}/api/radiology/files/${encodeURIComponent(fileId)}/${encodeURIComponent(sanitizeFilename(file.name))}?token=${encodeURIComponent(token)}`,
        path,
        contentType: file.contentType,
        size: file.size
      });
    }

    return { ok: true as const, uploaded };
  } catch (error) {
    return {
      ok: false as const,
      response: NextResponse.json(
        {
          error: error instanceof Error ? error.message : "No se pudieron guardar los archivos de radiologia en Firestore.",
          hint: "La subida pequena usa Firestore como respaldo; confirma permisos del service account para Cloud Firestore."
        },
        { status: 502 }
      )
    };
  }
}

async function attachUploads(input: z.infer<typeof attachUploadSchema>, access: AuthenticatedUser) {
  const state = getState();
  const patient = state.patients.find((item) => item.id === input.patientId && item.clinicId === input.clinicId);
  if (!patient) {
    return { ok: false as const, response: NextResponse.json({ error: "No se encontro el paciente para esta clinica." }, { status: 404 }) };
  }

  const shouldAttachToReport = input.reportId && !input.reportId.startsWith("__");
  let report = shouldAttachToReport ? patient.reports.find((item) => item.id === input.reportId) : undefined;
  if (shouldAttachToReport && !report) {
    return { ok: false as const, response: NextResponse.json({ error: "No se encontro el reporte medico indicado para este paciente." }, { status: 404 }) };
  }

  if (!report) {
    report = createRadiologyReport(patient);
    patient.reports.unshift(report);
  }

  const urls = input.uploaded.map((item) => item.url);
  report.medicalImages = Array.from(new Set([...report.medicalImages, ...urls]));
  report.status = "pendiente-aprobacion";
  report.signedByDoctor = "";
  delete report.approvedAt;
  patient.doctorApprovalRequired = true;
  patient.pendingDocuments = Array.from(new Set([...patient.pendingDocuments, report.type]));
  patient.updatedAt = new Date().toISOString();
  addEvent({
    clinicId: input.clinicId,
    type: "doctor.report.radiology_uploaded",
    message: `${input.uploaded.length} archivo(s) de radiologia agregados al reporte de ${patient.name}.`
  });
  await persistState();

  return {
    ok: true as const,
    response: NextResponse.json({
      uploaded: input.uploaded,
      attachedToReport: true,
      report,
      patient: { id: patient.id, name: patient.name, documentId: patient.documentId },
      state: getStateForAccess(access),
      warning: "Los archivos quedaron guardados en Firebase Storage y anexados al reporte medico del paciente."
    })
  };
}

function decodeInlineFile(dataBase64: string) {
  const commaIndex = dataBase64.indexOf(",");
  const encoded = commaIndex >= 0 ? dataBase64.slice(commaIndex + 1) : dataBase64;
  return Buffer.from(encoded, "base64");
}

async function handleInlineJsonUpload(input: z.infer<typeof inlineUploadSchema>, access: AuthenticatedUser, request: Request) {
  if (!canAccessClinic(access, input.clinicId)) {
    return NextResponse.json({ error: "No tienes acceso a esta clinica." }, { status: 403 });
  }

  const maxBytes = getUploadLimitBytes();
  const inlineMaxBytes = getInlineUploadLimitBytes();
  const totalBytes = input.inlineFiles.reduce((sum, file) => sum + file.size, 0);
  if (totalBytes > inlineMaxBytes) {
    return NextResponse.json(
      {
        error: `El lote supera el limite de subida JSON de ${(inlineMaxBytes / 1024 / 1024).toFixed(1)} MB.`,
        hint: "Para archivos mas grandes, usa subida directa a Firebase Storage o reduce el lote."
      },
      { status: 413 }
    );
  }

  const files: ServerRadiologyFile[] = [];
  for (const file of input.inlineFiles) {
    if (file.size > maxBytes) {
      return NextResponse.json({ error: `${file.name} supera el limite de ${Math.round(maxBytes / 1024 / 1024)} MB.` }, { status: 400 });
    }

    const buffer = decodeInlineFile(file.dataBase64);
    if (buffer.length === 0 || buffer.length !== file.size) {
      return NextResponse.json(
        {
          error: `El contenido de ${file.name} no coincide con el archivo seleccionado.`,
          hint: "Vuelve a seleccionar el archivo y reintenta la subida."
        },
        { status: 400 }
      );
    }

    files.push({
      name: file.name,
      contentType: file.contentType,
      size: file.size,
      buffer
    });
  }

  const saved = await saveInlineFilesToFirestore({
    clinicId: input.clinicId,
    patientId: input.patientId,
    reportId: input.reportId,
    files,
    origin: getPublicOrigin(request)
  });
  if (!saved.ok) return saved.response;

  return (
    await attachUploads(
      {
        clinicId: input.clinicId,
        patientId: input.patientId,
        reportId: input.reportId,
        uploaded: saved.uploaded
      },
      access
    )
  ).response;
}

async function handleJsonUpload(request: Request, access: AuthenticatedUser) {
  const body = await request.json().catch(() => null);

  const inlineParsed = inlineUploadSchema.safeParse(body);
  if (inlineParsed.success) {
    return handleInlineJsonUpload(inlineParsed.data, access, request);
  }

  const parsed = attachUploadSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Payload invalido",
        issues: parsed.error.flatten(),
        inlineIssues: inlineParsed.error.flatten()
      },
      { status: 400 }
    );
  }

  if (!canAccessClinic(access, parsed.data.clinicId)) {
    return NextResponse.json({ error: "No tienes acceso a esta clinica." }, { status: 403 });
  }

  await hydrateState();
  return (await attachUploads(parsed.data, access)).response;
}

async function handleServerMultipartUpload(request: Request, access: AuthenticatedUser) {
  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (contentLength > 4_000_000) {
    return NextResponse.json(
      {
        error: "El archivo es demasiado grande para pasar por Vercel.",
        hint: "La Web App debe subir directo a Firebase Storage. Recarga la pagina para usar el nuevo flujo de subida directa."
      },
      { status: 413 }
    );
  }

  const formData = await request.formData().catch(() => null);
  if (!formData) {
    return NextResponse.json({ error: "Formulario de subida invalido." }, { status: 400 });
  }

  const clinicId = getFormString(formData, "clinicId");
  const patientId = getFormString(formData, "patientId");
  const reportId = getFormString(formData, "reportId");

  if (!clinicId || !patientId) {
    return NextResponse.json({ error: "clinicId y patientId son requeridos." }, { status: 400 });
  }
  if (!canAccessClinic(access, clinicId)) {
    return NextResponse.json({ error: "No tienes acceso a esta clinica." }, { status: 403 });
  }

  const files = formData.getAll("files").filter(isUploadFile);
  if (files.length === 0) {
    return NextResponse.json({ error: "Selecciona al menos un archivo JPG o PDF." }, { status: 400 });
  }
  if (files.length > 8) {
    return NextResponse.json({ error: "Puedes subir hasta 8 archivos por lote." }, { status: 400 });
  }

  const maxBytes = getUploadLimitBytes();
  for (const file of files) {
    const contentType = getContentType(file);
    if (!acceptedTypes.has(contentType)) {
      return NextResponse.json({ error: `Archivo no permitido: ${file.name}. Usa JPG o PDF.` }, { status: 400 });
    }
    if (file.size > maxBytes) {
      return NextResponse.json({ error: `${file.name} supera el limite de ${Math.round(maxBytes / 1024 / 1024)} MB.` }, { status: 400 });
    }
  }

  await hydrateState();
  const state = getState();
  const patient = state.patients.find((item) => item.id === patientId && item.clinicId === clinicId);
  if (!patient) {
    return NextResponse.json({ error: "No se encontro el paciente para esta clinica." }, { status: 404 });
  }
  const shouldAttachToReport = reportId && !reportId.startsWith("__");
  const report = shouldAttachToReport ? patient?.reports.find((item) => item.id === reportId) : undefined;
  if (shouldAttachToReport && !report) {
    return NextResponse.json({ error: "No se encontro el reporte medico indicado para este paciente." }, { status: 404 });
  }
  const uploaded: UploadedRadiologyFile[] = [];

  try {
    const bucket = await getAdminStorageBucket();
    const timestamp = Date.now();

    for (const file of files) {
      const contentType = getContentType(file) as UploadedRadiologyFile["contentType"];
      const extension = acceptedTypes.get(contentType) ?? "bin";
      const token = randomUUID();
      const filename = sanitizeFilename(file.name);
      const storagePath = [
        "openclinic",
        clinicId,
        "patients",
        patientId,
        "reports",
        report?.id ?? "draft",
        "radiology",
        `${timestamp}-${randomUUID().slice(0, 8)}-${filename.endsWith(`.${extension}`) ? filename : `${filename}.${extension}`}`
      ].join("/");

      const storageFile = bucket.file(storagePath);
      await storageFile.save(Buffer.from(await file.arrayBuffer()), {
        resumable: false,
        metadata: {
          contentType,
          cacheControl: "private, max-age=0, no-transform",
          metadata: { firebaseStorageDownloadTokens: token, originalName: file.name, clinicId, patientId, reportId: report?.id ?? "" }
        }
      });

      uploaded.push({ name: file.name, url: buildDownloadUrl(bucket.name, storagePath, token), path: storagePath, contentType, size: file.size });
    }
  } catch (error) {
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "No se pudieron guardar los archivos en Firebase Storage.",
        hint: "Confirma FIREBASE_STORAGE_BUCKET/NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET en Vercel y que el service account tenga permisos de Storage."
      },
      { status: 502 }
    );
  }

  return (
    await attachUploads(
      {
        clinicId,
        patientId,
        reportId,
        uploaded
      },
      access
    )
  ).response;
}

export async function POST(request: Request) {
  const auth = await requireAuthenticatedUser(request);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const contentType = request.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    return handleJsonUpload(request, auth.user);
  }

  if (contentType.includes("multipart/form-data")) {
    return handleServerMultipartUpload(request, auth.user);
  }

  return NextResponse.json({
    error: "Tipo de subida no soportado.",
    hint: "Usa JSON con archivos ya subidos a Firebase Storage o recarga la Web App para usar el upload directo."
  }, { status: 415 });
}
