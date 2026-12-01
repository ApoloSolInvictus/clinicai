import { getAdminFirestore } from "./firebase-admin";

export type PatientClinicLink = {
  clinicId: string;
  patientId: string;
  status: "active";
  acceptedAt: string;
};

export type PatientPortalProfile = {
  uid: string;
  email: string;
  fullName: string;
  documentId: string;
  birthDate: string;
  phone: string;
  whatsapp: string;
  address: string;
  clinicLinks: PatientClinicLink[];
  updatedAt: string;
};

export const patientPortalProfiles = "openclinicPatientPortalProfiles";
export const clinicInvitations = "openclinicClinicInvitations";
export const clinicApplications = "openclinicClinicApplications";

export async function getPatientPortalProfile(uid: string) {
  const firestore = await getAdminFirestore();
  const snapshot = await firestore.collection(patientPortalProfiles).doc(uid).get();
  return snapshot.exists ? (snapshot.data() as PatientPortalProfile) : undefined;
}

export async function getActivePatientLinks(uid: string) {
  const profile = await getPatientPortalProfile(uid);
  return (profile?.clinicLinks ?? []).filter((link) => link.status === "active");
}

export function normalizeEmail(value: string) {
  return value.trim().toLowerCase();
}
