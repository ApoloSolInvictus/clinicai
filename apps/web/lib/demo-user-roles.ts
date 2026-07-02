export type DemoClinicRole = "clinic-admin" | "medico" | "cajera" | "contador" | "recepcion";

export type DemoUserRoleProfile = {
  role: DemoClinicRole;
  name: string;
  description: string;
};

export const demoUserRolesByEmail: Record<string, DemoUserRoleProfile> = {
  "1@7openclinic.com": {
    role: "clinic-admin",
    name: "Admin Clinica",
    description: "Opera una clinica completa y aprueba flujos administrativos."
  },
  "2@7openclinic.com": {
    role: "medico",
    name: "Medico",
    description: "Valida reportes medicos, recetas y horas clinicas."
  },
  "3@7openclinic.com": {
    role: "cajera",
    name: "Cajera",
    description: "Prepara cierres diarios, semanales y mensuales para contador."
  },
  "4@7openclinic.com": {
    role: "contador",
    name: "Contador",
    description: "Recibe cierres verificados y consolida control financiero."
  },
  "5@7openclinic.com": {
    role: "recepcion",
    name: "Recepcion",
    description: "Gestiona citas, pacientes y mensajes de confirmacion."
  }
};

export function getDemoUserRoleProfile(email: string | null | undefined) {
  return email ? demoUserRolesByEmail[email.trim().toLowerCase()] : undefined;
}

export function roleLabel(role: string) {
  const demoProfile = Object.values(demoUserRolesByEmail).find((item) => item.role === role);
  if (demoProfile) return demoProfile.name;
  if (role === "platform-admin") return "Admin Plataforma";
  if (role === "super-admin") return "Super Admin";
  return role;
}
