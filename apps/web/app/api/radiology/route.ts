import { NextResponse } from "next/server";
import { z } from "zod";
import { getState, hydrateState } from "@/lib/data";
import { canAccessClinic, requireAuthenticatedUser } from "@/lib/firebase-admin";
import { analyzeRadiologyImage, getDefaultRadiologyMessage } from "@/lib/radiology-ai";

export const runtime = "nodejs";
export const maxDuration = 60;

const defaultRadiologyLanguage = process.env.RADIOLOGY_DEFAULT_LANGUAGE === "es" ? "es" : "en";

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

  if (parsed.data.reportId && !patient.reports.some((report) => report.id === parsed.data.reportId)) {
    return NextResponse.json({ error: "No se encontro el reporte medico indicado para este paciente." }, { status: 404 });
  }

  try {
    const result = await analyzeRadiologyImage({
      imageUrl: parsed.data.imageUrl,
      message: parsed.data.message ?? getDefaultRadiologyMessage(parsed.data.language),
      language: parsed.data.language
    });

    return NextResponse.json({
      result,
      patient: {
        id: patient.id,
        name: patient.name,
        documentId: patient.documentId
      },
      warning: "Borrador generado por IA. Requiere revision, correccion y aprobacion de un medico antes de uso clinico o envio al paciente."
    });
  } catch (error) {
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "No se pudo analizar la radiografia con RapidAPI."
      },
      { status: 502 }
    );
  }
}
