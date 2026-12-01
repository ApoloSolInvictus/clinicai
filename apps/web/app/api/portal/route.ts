import { NextResponse } from "next/server";
import { z } from "zod";
import { getState, hydrateState, persistState, upsertPatient } from "@/lib/data";
import { getAdminFirestore, isFirebaseAdminConfigured, requireAuthenticatedUser } from "@/lib/firebase-admin";
import { clinicInvitations, getPatientPortalProfile, normalizeEmail, patientPortalProfiles } from "@/lib/patient-portal";

const profileSchema = z.object({
  fullName: z.string().trim().min(2).max(140),
  birthDate: z.string().max(20).default(""),
  phone: z.string().trim().max(80).default(""),
  whatsapp: z.string().trim().max(80).default(""),
  address: z.string().trim().max(260).default("")
});

export async function GET(request: Request) {
  if (!isFirebaseAdminConfigured()) return NextResponse.json({ error: "Firestore Admin no esta configurado." }, { status: 503 });
  const auth = await requireAuthenticatedUser(request);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  if (auth.user.role !== "patient" || !auth.user.email) {
    return NextResponse.json({ error: "El portal personal requiere una cuenta de paciente." }, { status: 403 });
  }

  const [profile, firestore] = await Promise.all([
    getPatientPortalProfile(auth.user.uid),
    getAdminFirestore()
  ]);
  if (!profile) return NextResponse.json({ error: "No se encontro el perfil del portal." }, { status: 404 });

  const invitations = await firestore.collection(clinicInvitations).where("patientEmail", "==", normalizeEmail(auth.user.email)).get();
  return NextResponse.json({
    profile,
    invitations: invitations.docs.map((doc) => doc.data()).filter((item) => item.status === "pending")
  });
}

export async function PATCH(request: Request) {
  if (!isFirebaseAdminConfigured()) return NextResponse.json({ error: "Firestore Admin no esta configurado." }, { status: 503 });
  const auth = await requireAuthenticatedUser(request);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  if (auth.user.role !== "patient" || !auth.user.email) {
    return NextResponse.json({ error: "Solo el paciente puede actualizar su perfil." }, { status: 403 });
  }

  const parsed = profileSchema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: "Datos personales invalidos." }, { status: 400 });

  const firestore = await getAdminFirestore();
  const profileRef = firestore.collection(patientPortalProfiles).doc(auth.user.uid);
  const profileSnapshot = await profileRef.get();
  if (!profileSnapshot.exists) return NextResponse.json({ error: "No se encontro el perfil." }, { status: 404 });
  const profile = profileSnapshot.data()!;
  const updatedProfile = { ...profile, ...parsed.data, email: normalizeEmail(auth.user.email), updatedAt: new Date().toISOString() };
  await profileRef.set(updatedProfile);

  await hydrateState();
  const linkedPatientIds = (Array.isArray(profile.clinicLinks) ? profile.clinicLinks : []) as { clinicId: string; patientId: string; status: string }[];
  linkedPatientIds.filter((link) => link.status === "active").forEach((link) => {
    const patient = getState().patients.find((item) => item.clinicId === link.clinicId && item.id === link.patientId);
    if (!patient) return;
    upsertPatient({
      ...patient,
      name: parsed.data.fullName,
      birthDate: parsed.data.birthDate,
      phone: parsed.data.phone,
      whatsapp: parsed.data.whatsapp,
      address: parsed.data.address,
      email: normalizeEmail(auth.user.email!)
    });
  });
  await persistState();

  return NextResponse.json({ profile: updatedProfile });
}
