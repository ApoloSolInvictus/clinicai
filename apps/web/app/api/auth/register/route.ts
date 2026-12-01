import { NextResponse } from "next/server";
import { z } from "zod";
import { getAdminAuth, getAdminFirestore, isFirebaseAdminConfigured } from "@/lib/firebase-admin";
import { completePendingRegistration, type RegistrationPayload } from "@/lib/registration";

const payloadSchema = z.discriminatedUnion("accountType", [
  z.object({
    accountType: z.literal("clinic"),
    clinicName: z.string().trim().min(2).max(140),
    ownerName: z.string().trim().min(2).max(140),
    region: z.string().trim().min(2).max(120),
    phone: z.string().trim().max(80).default("")
  }),
  z.object({
    accountType: z.literal("patient"),
    fullName: z.string().trim().min(2).max(140),
    documentId: z.string().trim().min(1).max(80),
    birthDate: z.string().max(20).default(""),
    phone: z.string().trim().max(80).default(""),
    whatsapp: z.string().trim().max(80).default(""),
    address: z.string().trim().max(260).default("")
  })
]);

export async function POST(request: Request) {
  if (process.env.FIREBASE_AUTH_DISABLED === "true" || process.env.FIREBASE_AUTH_DISABLED === "1") {
    return NextResponse.json({ error: "El registro requiere Firebase Auth activo." }, { status: 503 });
  }
  if (!isFirebaseAdminConfigured()) return NextResponse.json({ error: "Firebase Admin no esta configurado en el servidor." }, { status: 503 });

  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim();
  if (!token) return NextResponse.json({ error: "Sesion requerida." }, { status: 401 });

  let identity;
  try {
    identity = await (await getAdminAuth()).verifyIdToken(token);
  } catch {
    return NextResponse.json({ error: "Token de Firebase invalido." }, { status: 401 });
  }

  const parsed = payloadSchema.safeParse(await request.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Datos de registro invalidos.", issues: parsed.error.flatten() }, { status: 400 });
  }
  if (!identity.email) return NextResponse.json({ error: "La cuenta debe tener un correo." }, { status: 400 });

  const auth = await getAdminAuth();
  const user = await auth.getUser(identity.uid);
  const existingRole = typeof user.customClaims?.role === "string" ? user.customClaims.role : "";
  if (existingRole && existingRole !== "unregistered") {
    return NextResponse.json({ error: "Esta cuenta ya tiene un tipo de acceso asignado." }, { status: 409 });
  }

  const firestore = await getAdminFirestore();
  await firestore.collection("openclinicRegistrationRequests").doc(identity.uid).set({
    uid: identity.uid,
    email: identity.email,
    payload: parsed.data as RegistrationPayload,
    submittedAt: new Date().toISOString()
  });

  if (!user.emailVerified) {
    return NextResponse.json({ completed: false, requiresEmailVerification: true });
  }

  try {
    return NextResponse.json(await completePendingRegistration(identity.uid, identity.email));
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "No se pudo completar el registro." }, { status: 400 });
  }
}
