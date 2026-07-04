import { NextResponse } from "next/server";
import { z } from "zod";
import { getState, hydrateState } from "@/lib/data";
import { canAccessClinic, getAdminFirestore, requireAuthenticatedUser } from "@/lib/firebase-admin";
import type { RadiologyImageFile } from "@/lib/radiology-ai";
import { analyzeRadiologyImage, getDefaultRadiologyMessage } from "@/lib/radiology-ai";

export const runtime = "nodejs";
export const maxDuration = 60;

const defaultRadiologyLanguage = process.env.RADIOLOGY_DEFAULT_LANGUAGE === "es" ? "es" : "en";

function radiologyFileCollectionName() {
  return process.env.OPENCLINIC_RADIOLOGY_FILE_COLLECTION || "openclinic-radiology-files";
}

async function getInternalRadiologyFile(imageUrl: string, clinicId: string, patientId: string): Promise<RadiologyImageFile | undefined> {
  const url = new URL(imageUrl);
  const segments = url.pathname.split("/").filter(Boolean);
  const filesIndex = segments.findIndex((segment, index) => segment === "files" && segments[index - 1] === "radiology");
  if (filesIndex < 0) return undefined;

  const fileId = segments[filesIndex + 1];
  const token = url.searchParams.get("token") ?? "";
  if (!fileId || !token) return undefined;

  const snapshot = await (await getAdminFirestore()).collection(radiologyFileCollectionName()).doc(fileId).get();
  const data = snapshot.data();
  if (
    !snapshot.exists ||
    !data ||
    data.token !== token ||
    data.clinicId !== clinicId ||
    data.patientId !== patientId ||
    typeof data.dataBase64 !== "string"
  ) {
    return undefined;
  }

  return {
    name: typeof data.name === "string" ? data.name : "radiology-image.jpg",
    contentType: typeof data.contentType === "string" ? data.contentType : "application/octet-stream",
    buffer: Buffer.from(data.dataBase64, "base64")
  };
}

const radiologySchema = z.object({
  clinicId: z.string().min(1),
  patientId: z.string().min(1),
  reportId: z.string().min(1).optional(),
  imageUrl: z
    .string()
    .url()
    .refine((value) => value.startsWith("https://"), "La radiografia debe venir desde una URL publica HTTPS."),
  message: z.string().min(6).max(900).optional(),
  language: z.enum(["es", "en"]).default(defaultRadiologyLanguage)
});

export async function POST(request: Request) {
  const auth = await requireAuthenticatedUser(request);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  if (process.env.RADIOLOGY_AI_ENABLED === "false") {
    return NextResponse.json({ error: "La IA radiologica esta desactivada por configuracion." }, { status: 503 });
  }

  try {
    const parsed = radiologySchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: "Payload invalido", issues: parsed.error.flatten() }, { status: 400 });
    }

    if (!canAccessClinic(auth.user, parsed.data.clinicId)) {
      return NextResponse.json({ error: "No tienes acceso a esta clinica." }, { status: 403 });
    }

    await hydrateState();
    const state = getState();
    const patient = state.patients.find((item) => item.id === parsed.data.patientId && item.clinicId === parsed.data.clinicId);
    if (!patient) {
      return NextResponse.json({ error: "No se encontro el paciente para esta clinica." }, { status: 404 });
    }

    const reportFound = parsed.data.reportId ? patient.reports.some((report) => report.id === parsed.data.reportId) : true;
    const reportWarning =
      parsed.data.reportId && !reportFound
        ? "El reporte indicado aun no estaba sincronizado en esta instancia; se ejecuto el analisis radiologico usando paciente, clinica e imagen."
        : "";

    const imageFile = await getInternalRadiologyFile(parsed.data.imageUrl, parsed.data.clinicId, parsed.data.patientId);
    const result = await analyzeRadiologyImage({
      imageUrl: parsed.data.imageUrl,
      message: parsed.data.message ?? getDefaultRadiologyMessage(parsed.data.language),
      language: parsed.data.language,
      imageFile
    });

    return NextResponse.json({
      result,
      patient: {
        id: patient.id,
        name: patient.name,
        documentId: patient.documentId
      },
      warning: [
        "Borrador generado por IA. Requiere revision, correccion y aprobacion de un medico antes de uso clinico o envio al paciente.",
        reportWarning
      ]
        .filter(Boolean)
        .join(" ")
    });
  } catch (error) {
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "No se pudo analizar la radiografia con RapidAPI.",
        hint:
          "La API central capturo el fallo y devolvio JSON. Si el mensaje menciona tiempo limite, baja RADIOLOGY_RAPIDAPI_TIMEOUT_MS o usa cola/local para analisis mas largos."
      },
      { status: 502 }
    );
  }
}
