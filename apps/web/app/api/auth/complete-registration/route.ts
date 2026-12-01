import { NextResponse } from "next/server";
import { getAdminAuth, isFirebaseAdminConfigured } from "@/lib/firebase-admin";
import { completePendingRegistration } from "@/lib/registration";

export async function POST(request: Request) {
  if (process.env.FIREBASE_AUTH_DISABLED === "true" || process.env.FIREBASE_AUTH_DISABLED === "1") {
    return NextResponse.json({ error: "El registro requiere Firebase Auth activo." }, { status: 503 });
  }
  if (!isFirebaseAdminConfigured()) return NextResponse.json({ error: "Firebase Admin no esta configurado en el servidor." }, { status: 503 });

  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim();
  if (!token) return NextResponse.json({ error: "Sesion requerida." }, { status: 401 });

  try {
    const auth = await getAdminAuth();
    const identity = await auth.verifyIdToken(token);
    const user = await auth.getUser(identity.uid);
    if (!user.email || !user.emailVerified) {
      return NextResponse.json({ error: "Verifica tu correo antes de activar la cuenta." }, { status: 403 });
    }
    return NextResponse.json(await completePendingRegistration(identity.uid, user.email));
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "No se pudo completar el registro." }, { status: 400 });
  }
}
