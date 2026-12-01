import { NextResponse } from "next/server";
import { z } from "zod";
import { getAdminAuth, getAdminFirestore, isFirebaseAdminConfigured, requireAuthenticatedUser } from "@/lib/firebase-admin";
import { clinicApplications } from "@/lib/patient-portal";
import { getStateForAccess, hydrateState, persistState, upsertClinic } from "@/lib/data";

const reviewSchema = z.object({
  applicationId: z.string().min(1),
  decision: z.enum(["approve", "reject"]),
  reviewNote: z.string().max(1000).default("")
});

function canReview(role: string) {
  return role === "platform-admin" || role === "super-admin";
}

export async function GET(request: Request) {
  if (!isFirebaseAdminConfigured()) return NextResponse.json({ error: "Firestore Admin no esta configurado." }, { status: 503 });
  const auth = await requireAuthenticatedUser(request);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  if (!canReview(auth.user.role)) return NextResponse.json({ error: "Solo el administrador de plataforma puede revisar clinicas." }, { status: 403 });

  const firestore = await getAdminFirestore();
  const snapshot = await firestore.collection(clinicApplications).where("status", "==", "pending").get();
  return NextResponse.json({ applications: snapshot.docs.map((doc) => doc.data()) });
}

export async function PATCH(request: Request) {
  if (!isFirebaseAdminConfigured()) return NextResponse.json({ error: "Firestore Admin no esta configurado." }, { status: 503 });
  const auth = await requireAuthenticatedUser(request);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  if (!canReview(auth.user.role)) return NextResponse.json({ error: "Solo el administrador de plataforma puede revisar clinicas." }, { status: 403 });

  const parsed = reviewSchema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: "Solicitud de revision invalida." }, { status: 400 });

  const firestore = await getAdminFirestore();
  const ref = firestore.collection(clinicApplications).doc(parsed.data.applicationId);
  const snapshot = await ref.get();
  if (!snapshot.exists) return NextResponse.json({ error: "Solicitud no encontrada." }, { status: 404 });

  const application = snapshot.data()!;
  if (application.status !== "pending") return NextResponse.json({ error: "La solicitud ya fue revisada." }, { status: 409 });

  const now = new Date().toISOString();
  if (parsed.data.decision === "approve") {
    if (typeof application.uid !== "string" || typeof application.clinicId !== "string") {
      return NextResponse.json({ error: "La solicitud no contiene una identidad valida." }, { status: 400 });
    }

    await hydrateState();
    upsertClinic({ id: application.clinicId, name: application.clinicName, region: application.region });
    await persistState();
    await (await getAdminAuth()).setCustomUserClaims(application.uid, {
      role: "clinic-admin",
      clinicIds: [application.clinicId],
      allClinics: false
    });
  } else if (typeof application.uid === "string") {
    await (await getAdminAuth()).setCustomUserClaims(application.uid, {
      role: "clinic-rejected",
      clinicIds: [],
      allClinics: false
    });
  }

  await ref.update({
    status: parsed.data.decision === "approve" ? "approved" : "rejected",
    reviewNote: parsed.data.reviewNote,
    reviewedAt: now,
    reviewedBy: auth.user.uid
  });

  await hydrateState();
  return NextResponse.json({
    application: { ...application, status: parsed.data.decision === "approve" ? "approved" : "rejected", reviewNote: parsed.data.reviewNote, reviewedAt: now },
    state: getStateForAccess(auth.user)
  });
}
