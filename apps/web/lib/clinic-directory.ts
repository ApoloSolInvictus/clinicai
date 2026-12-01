import type { Clinic } from "./data";

type ClinicInput = Partial<Pick<Clinic, "name" | "region">> & { id?: string };

const defaultClinicId = process.env.FIREBASE_DEFAULT_CLINIC_ID ?? "clinic-san-jose";
const defaultRegion = process.env.CLINIC_REGION ?? "Costa Rica";

function unique(values: string[]) {
  return Array.from(new Set(values.map((value) => value.trim()).filter(Boolean)));
}

function parseClinicInputs(): ClinicInput[] {
  const raw = process.env.OPENCLINIC_CLINICS_JSON;
  if (!raw) return [];

  try {
    const parsed = JSON.parse(raw) as Record<string, ClinicInput> | ClinicInput[];
    if (Array.isArray(parsed)) return parsed.filter((clinic) => clinic.id);
    return Object.entries(parsed).map(([id, clinic]) => ({ ...clinic, id }));
  } catch {
    return [];
  }
}

function getClinicInputs() {
  const inputs = parseClinicInputs();
  const ids = unique([
    defaultClinicId,
    ...(process.env.OPENCLINIC_CLINIC_IDS ?? "").split(","),
    ...inputs.map((clinic) => clinic.id ?? "")
  ]);
  const metadata = new Map(inputs.map((clinic) => [clinic.id!, clinic]));

  return ids.map((id) => {
    const configured = metadata.get(id);
    return {
      id,
      name: configured?.name ?? (id === defaultClinicId ? process.env.CLINIC_NAME ?? "Clinica San Jose" : id),
      region: configured?.region ?? defaultRegion
    };
  });
}

export function getConfiguredClinicIds() {
  return getClinicInputs().map((clinic) => clinic.id);
}

export function getPublicClinic(clinicId: string): Clinic {
  return getClinicInputs().find((clinic) => clinic.id === clinicId) ?? {
    id: clinicId,
    name: clinicId,
    region: defaultRegion
  };
}

export function getPublicClinics(): Clinic[] {
  return getClinicInputs();
}
