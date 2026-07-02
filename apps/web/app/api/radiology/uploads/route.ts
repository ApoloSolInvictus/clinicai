import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { addEvent, getState, getStateForAccess, hydrateState, persistState } from "@/lib/data";
import { canAccessClinic, getAdminStorageBucket, requireAuthenticatedUser } from "@/lib/firebase-admin";

export const runtime = "nodejs";
export const maxDuration = 60;

type UploadedRadiologyFile = {
  name: string;
  url: string;
  path: string;
  contentType: string;
  size: number;
};

const acceptedTypes = new Map([
  ["image/jpeg", "jpg"],
  ["application/pdf", "pdf"]
]);

function getUploadLimitBytes() {
  const configured = Number(process.env.RADIOLOGY_UPLOAD_MAX_FILE_MB ?? 8);
  const megabytes = Number.isFinite(configured) && configured > 0 ? configured : 8;
  return megabytes * 1024 * 1024;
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

export async function POST(request: Request) {
  const auth = await requireAuthenticatedUser(request);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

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
  if (!canAccessClinic(auth.user, clinicId)) {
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
  const report = shouldAttachToReport ? patient.reports.find((item) => item.id === reportId) : undefined;
  if (shouldAttachToReport && !report) {
    return NextResponse.json({ error: "No se encontro el reporte medico indicado para este paciente." }, { status: 404 });
  }

  const uploaded: UploadedRadiologyFile[] = [];
  try {
    const bucket = await getAdminStorageBucket();
    const timestamp = Date.now();

    for (const file of files) {
      const contentType = getContentType(file);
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
          metadata: {
            firebaseStorageDownloadTokens: token,
            originalName: file.name,
            clinicId,
            patientId,
            reportId: report?.id ?? ""
          }
        }
      });

      uploaded.push({
        name: file.name,
        url: buildDownloadUrl(bucket.name, storagePath, token),
        path: storagePath,
        contentType,
        size: file.size
      });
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

  if (report) {
    const urls = uploaded.map((item) => item.url);
    report.medicalImages = Array.from(new Set([...report.medicalImages, ...urls]));
    report.status = "pendiente-aprobacion";
    report.signedByDoctor = "";
    delete report.approvedAt;
    patient.doctorApprovalRequired = true;
    patient.pendingDocuments = Array.from(new Set([...patient.pendingDocuments, report.type]));
    patient.updatedAt = new Date().toISOString();
    addEvent({
      clinicId,
      type: "doctor.report.radiology_uploaded",
      message: `${uploaded.length} archivo(s) de radiologia agregados al reporte de ${patient.name}.`
    });
    await persistState();
  }

  return NextResponse.json({
    uploaded,
    attachedToReport: Boolean(report),
    state: getStateForAccess(auth.user),
    warning: "Los archivos quedaron disponibles por URL HTTPS con token para analisis IA y envio autorizado al paciente."
  });
}
