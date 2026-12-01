import { getAdminAuth, getAdminFirestore } from "./firebase-admin";
import {
  clinicApplications,
  patientPortalProfiles,
  type PatientPortalProfile
} from "./patient-portal";

type ClinicRegistrationPayload = {
  accountType: "clinic";
  clinicName: string;
  ownerName: string;
  region: string;
  phone: string;
};

type PatientRegistrationPayload = {
  accountType: "patient";
  fullName: string;
  documentId: string;
  birthDate: string;
  phone: string;
  whatsapp: string;
  address: string;
};

export type RegistrationPayload = ClinicRegistrationPayload | PatientRegistrationPayload;

function clinicSlug(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 42) || "sede";
}

export async function completePendingRegistration(uid: string, email: string) {
  const [{ emailVerified, customClaims }, firestore, auth] = await Promise.all([
    (await getAdminAuth()).getUser(uid),
    getAdminFirestore(),
    getAdminAuth()
  ]);
  if (!emailVerified) return { completed: false, requiresEmailVerification: true } as const;

  const pendingRef = firestore.collection("openclinicRegistrationRequests").doc(uid);
  const pendingSnapshot = await pendingRef.get();
  if (!pendingSnapshot.exists) return { completed: false } as const;

  const pending = pendingSnapshot.data() as { email: string; payload: RegistrationPayload };
  if (pending.email.trim().toLowerCase() !== email.trim().toLowerCase()) {
    throw new Error("El correo verificado no coincide con la solicitud de registro.");
  }

  const role = typeof customClaims?.role === "string" ? customClaims.role : "";
  if (role && role !== "unregistered") {
    throw new Error("Esta cuenta ya tiene un rol asignado. Contacta al administrador de OpenClinic.");
  }

  const now = new Date().toISOString();
  if (pending.payload.accountType === "patient") {
    const profile: PatientPortalProfile = {
      uid,
      email: pending.email,
      fullName: pending.payload.fullName.trim(),
      documentId: pending.payload.documentId.trim(),
      birthDate: pending.payload.birthDate,
      phone: pending.payload.phone.trim(),
      whatsapp: pending.payload.whatsapp.trim(),
      address: pending.payload.address.trim(),
      clinicLinks: [],
      updatedAt: now
    };
    await firestore.collection(patientPortalProfiles).doc(uid).set(profile);
    await auth.setCustomUserClaims(uid, { role: "patient", clinicIds: [], allClinics: false });
    await pendingRef.delete();
    return { completed: true, role: "patient" } as const;
  }

  const applicationId = uid;
  const clinicId = `clinic-${clinicSlug(pending.payload.clinicName)}-${uid.slice(0, 6).toLowerCase()}`;
  await firestore.collection(clinicApplications).doc(applicationId).set({
    id: applicationId,
    uid,
    email: pending.email,
    clinicId,
    clinicName: pending.payload.clinicName.trim(),
    ownerName: pending.payload.ownerName.trim(),
    region: pending.payload.region.trim(),
    phone: pending.payload.phone.trim(),
    status: "pending",
    submittedAt: now,
    reviewedAt: "",
    reviewedBy: ""
  });
  await auth.setCustomUserClaims(uid, { role: "clinic-pending", clinicIds: [], allClinics: false });
  await pendingRef.delete();
  return { completed: true, role: "clinic-pending", applicationId } as const;
}
