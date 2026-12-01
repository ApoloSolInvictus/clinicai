import { NextResponse } from "next/server";
import { z } from "zod";
import { getState, hydrateState, persistState } from "@/lib/data";
import { canAccessClinic, getAdminFirestore, isFirebaseAdminConfigured, requireAuthenticatedUser } from "@/lib/firebase-admin";
import { clinicInvitations, getPatientPortalProfile, normalizeEmail, patientPortalProfiles } from "@/lib/patient-portal";

const inviteSchema = z.object({ patientId: z.string().min(1) });
const responseSchema = z.object({ invitationId: z.string().min(1), decision: z.enum(["accept", "decline"]) });

function normalizeDocumentId(value: string) {
  return value.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export async function POST(request: Request) {
  if (!isFirebaseAdminConfigured()) return NextResponse.json({ error: "Firestore Admin no esta configurado." }, { status: 503 });
  const auth = await requireAuthenticatedUser(request);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const parsed = inviteSchema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: "Paciente invalido." }, { status: 400 });

  await hydrateState();
  const patient = getState().patients.find((item) => item.id === parsed.data.patientId);
  if (!patient || !canAccessClinic(auth.user, patient.clinicId)) {
    return NextResponse.json({ error: "No tienes acceso a este perfil de paciente." }, { status: 403 });
  }
  if (!patient.email) return NextResponse.json({ error: "Agrega un correo al perfil antes de invitarlo." }, { status: 400 });

  const firestore = await getAdminFirestore();
  const invitationId = `${patient.clinicId}_${patient.id}`;
  const ref = firestore.collection(clinicInvitations).doc(invitationId);
  const existing = await ref.get();
  if (existing.exists && existing.data()?.status === "accepted") {
    return NextResponse.json({ error: "Este paciente ya acepto la invitacion." }, { status: 409 });
  }

  const clinic = getState().clinics.find((item) => item.id === patient.clinicId);
  const invitation = {
    id: invitationId,
    clinicId: patient.clinicId,
    clinicName: clinic?.name ?? patient.clinicId,
    patientId: patient.id,
    patientName: patient.name,
    patientEmail: normalizeEmail(patient.email),
    status: "pending",
    createdBy: auth.user.uid,
    createdAt: new Date().toISOString()
  };
  await ref.set(invitation);
  return NextResponse.json({ invitation, message: "Invitacion creada. El paciente la vera al entrar a su portal." });
}

export async function PATCH(request: Request) {
  if (!isFirebaseAdminConfigured()) return NextResponse.json({ error: "Firestore Admin no esta configurado." }, { status: 503 });
  const auth = await requireAuthenticatedUser(request);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  if (auth.user.role !== "patient" || !auth.user.email || !auth.user.emailVerified) {
    return NextResponse.json({ error: "Verifica el correo de tu cuenta de paciente para responder invitaciones." }, { status: 403 });
  }

  const parsed = responseSchema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: "Respuesta de invitacion invalida." }, { status: 400 });

  const firestore = await getAdminFirestore();
  const invitationRef = firestore.collection(clinicInvitations).doc(parsed.data.invitationId);
  const invitationSnapshot = await invitationRef.get();
  if (!invitationSnapshot.exists) return NextResponse.json({ error: "Invitacion no encontrada." }, { status: 404 });
  const invitation = invitationSnapshot.data()!;
  if (invitation.status !== "pending" || invitation.patientEmail !== normalizeEmail(auth.user.email)) {
    return NextResponse.json({ error: "La invitacion no esta disponible para esta cuenta." }, { status: 403 });
  }

  if (parsed.data.decision === "accept") {
    const profile = await getPatientPortalProfile(auth.user.uid);
    if (!profile) return NextResponse.json({ error: "No se encontro el perfil de paciente." }, { status: 404 });
    await hydrateState();
    const patient = getState().patients.find((item) => item.clinicId === invitation.clinicId && item.id === invitation.patientId);
    if (
      !patient ||
      normalizeEmail(patient.email) !== normalizeEmail(auth.user.email) ||
      normalizeDocumentId(patient.documentId) !== normalizeDocumentId(profile.documentId)
    ) {
      return NextResponse.json({ error: "El correo o documento de la invitacion no coincide con el perfil clinico." }, { status: 409 });
    }

    const links = Array.isArray(profile.clinicLinks) ? profile.clinicLinks : [];
    const exists = links.some((link: { clinicId: string; patientId: string }) => link.clinicId === invitation.clinicId && link.patientId === invitation.patientId);
    const acceptedAt = new Date().toISOString();
    await firestore.collection(patientPortalProfiles).doc(auth.user.uid).set({
      ...profile,
      clinicLinks: exists ? links : [...links, { clinicId: invitation.clinicId, patientId: invitation.patientId, status: "active", acceptedAt }],
      updatedAt: acceptedAt
    });
    await invitationRef.update({ status: "accepted", acceptedAt });
  } else {
    await invitationRef.update({ status: "declined", declinedAt: new Date().toISOString() });
  }

  return NextResponse.json({ ok: true, decision: parsed.data.decision });
}
