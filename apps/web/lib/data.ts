import { getPublicClinic, getPublicClinics } from "./clinic-directory";
import { getAdminFirestore, isFirebaseAdminConfigured } from "./firebase-admin";

export type TaskIntent =
  | "agenda"
  | "correos"
  | "contabilidad"
  | "historial"
  | "operaciones";

export type Clinic = {
  id: string;
  name: string;
  region: string;
};

export type AutomationTask = {
  id: string;
  clinicId: string;
  intent: TaskIntent;
  priority: "normal" | "alta" | "critica";
  prompt: string;
  status: "queued" | "completed" | "failed";
  createdAt: string;
  result?: unknown;
};

export type RoleDefinition = {
  id: string;
  name: string;
  scope: string;
  permissions: string[];
  description: string;
};

export type StaffMember = {
  id: string;
  clinicId: string;
  name: string;
  role: string;
  email: string;
  phone: string;
  licenseNumber: string;
  specialty: string;
  status: "activo" | "pendiente" | "suspendido";
  verifiedHoursMonth: number;
  defaultHonorarium: number;
  currency: string;
  paymentMethod: string;
  serviceIds: string[];
  signatureLabel: string;
  reportApprovalEnabled: boolean;
  notes: string;
  updatedAt: string;
};

export type StaffUpsertInput = Omit<StaffMember, "id" | "updatedAt"> & {
  id?: string;
};

export type DoctorSchedule = {
  id: string;
  clinicId: string;
  doctorId: string;
  doctorName: string;
  specialty: string;
  day: string;
  startsAt: string;
  endsAt: string;
  verifiedHours: number;
  appointments: number;
  status: "verificado" | "pendiente" | "conflicto";
};

export type DoctorScheduleUpsertInput = Omit<DoctorSchedule, "id"> & {
  id?: string;
};

export type AppointmentChannel = "email" | "whatsapp";

export type ServiceCatalogItem = {
  id: string;
  clinicId: string;
  name: string;
  specialty: string;
  durationMinutes: number;
  price: number;
  ivaRate: number;
  currency: string;
  doctorHonorarium: number;
  preparationInstructions: string;
  requiresReportApproval: boolean;
};

export type ServiceCatalogUpsertInput = Omit<ServiceCatalogItem, "id"> & {
  id?: string;
};

export type AppointmentRecord = {
  id: string;
  clinicId: string;
  patientId: string;
  patientName: string;
  doctorId: string;
  doctorName: string;
  serviceId: string;
  serviceName: string;
  startsAt: string;
  endsAt: string;
  serviceSubtotal: number;
  ivaRate: number;
  ivaAmount: number;
  price: number;
  currency: string;
  doctorHonorarium: number;
  status: "solicitada" | "confirmada" | "en-consulta" | "completada" | "cancelada";
  paymentStatus: "pendiente" | "pagado" | "facturado";
  reminderChannels: AppointmentChannel[];
  reminderStatus: "pendiente" | "programado" | "enviado" | "fallo";
  reportDeliveryStatus: "pendiente" | "aprobacion-medica" | "listo-envio" | "enviado";
  createdBy: string;
  notes: string;
  updatedAt: string;
};

export type AppointmentUpsertInput = Omit<AppointmentRecord, "id" | "updatedAt"> & {
  id?: string;
};

export type PatientCommunicationPreference = {
  email: boolean;
  whatsapp: boolean;
};

export type PatientReport = {
  id: string;
  title: string;
  type: "reporte-medico" | "recetario" | "laboratorio" | "imagen" | "referencia" | "seguimiento";
  status: "borrador" | "pendiente-aprobacion" | "aprobado" | "enviado";
  doctorName: string;
  createdAt: string;
  approvedAt?: string;
  summary: string;
  prescription: string;
  nextAppointment: string;
  medicalImages: string[];
  signedByDoctor: string;
  deliveryChannels: ("email" | "whatsapp")[];
};

export type PatientInstruction = {
  id: string;
  service: string;
  category: "preparacion" | "medicamento" | "post-consulta" | "recordatorio";
  status: "pendiente" | "aprobacion-medica" | "aprobado" | "enviado";
  text: string;
  channels: ("email" | "whatsapp")[];
  scheduledFor: string;
};

export type PatientRecord = {
  id: string;
  clinicId: string;
  name: string;
  documentId: string;
  birthDate: string;
  sex: "femenino" | "masculino" | "otro";
  phone: string;
  whatsapp: string;
  email: string;
  address: string;
  emergencyContact: string;
  insuranceProvider: string;
  allergies: string;
  chronicConditions: string;
  lastVisit: string;
  nextAppointment: string;
  nextService: string;
  assignedDoctor: string;
  risk: "bajo" | "medio" | "alto";
  communication: PatientCommunicationPreference;
  pendingDocuments: string[];
  reports: PatientReport[];
  instructions: PatientInstruction[];
  doctorApprovalRequired: boolean;
  notes: string;
  updatedAt: string;
};

export type PatientUpsertInput = Omit<PatientRecord, "id" | "updatedAt"> & {
  id?: string;
};

export type CashRegister = {
  id: string;
  clinicId: string;
  period: "diario" | "semanal" | "mensual";
  revenue: number;
  expenses: number;
  pendingInvoices: number;
  currency: string;
  status: "abierto" | "listo-contador" | "requiere-revision" | "cerrado";
  preparedBy: string;
  updatedAt: string;
};

export type CashPaymentMethod = "efectivo" | "tarjeta" | "sinpe" | "transferencia";

export type CashTransaction = {
  id: string;
  clinicId: string;
  appointmentId?: string;
  patientId?: string;
  patientName: string;
  serviceName: string;
  method: CashPaymentMethod;
  amount: number;
  currency: string;
  status: "pendiente" | "completado" | "anulado";
  reference: string;
  receivedBy: string;
  paidAt: string;
  notes: string;
};

export type CashExpense = {
  id: string;
  clinicId: string;
  category: "empresa" | "medicos" | "insumos" | "servicios" | "alquiler" | "otros";
  description: string;
  amount: number;
  currency: string;
  method: CashPaymentMethod;
  status: "pendiente" | "pagado" | "registrado";
  vendor: string;
  paidAt: string;
  notes: string;
};

export type PendingInvoice = {
  id: string;
  clinicId: string;
  appointmentId?: string;
  patientId?: string;
  patientName: string;
  concept: string;
  amount: number;
  currency: string;
  dueDate: string;
  status: "pendiente" | "pagada" | "vencida";
  notes: string;
};

export type CashTransactionInput = Omit<CashTransaction, "id"> & {
  id?: string;
};

export type CashExpenseInput = Omit<CashExpense, "id"> & {
  id?: string;
};

export type PendingInvoiceInput = Omit<PendingInvoice, "id"> & {
  id?: string;
};

export type CashRegisterInput = Omit<CashRegister, "id" | "updatedAt"> & {
  id?: string;
};

export type ReportSummary = {
  id: string;
  clinicId: string;
  title: string;
  ownerRole: string;
  status: "listo" | "pendiente" | "requiere-aprobacion";
  updatedAt: string;
  metrics: { label: string; value: string }[];
};

export type AutomationTemplate = {
  id: string;
  clinicId: string;
  name: string;
  intent: TaskIntent;
  role: string;
  priority: "normal" | "alta" | "critica";
  prompt: string;
  expectedOutput: string;
};

export type EventLog = {
  id: string;
  clinicId: string;
  type: string;
  message: string;
  at: string;
};

export type CentralState = {
  clinics: Clinic[];
  tasks: AutomationTask[];
  events: EventLog[];
  roles: RoleDefinition[];
  staff: StaffMember[];
  schedules: DoctorSchedule[];
  serviceCatalog: ServiceCatalogItem[];
  appointments: AppointmentRecord[];
  patients: PatientRecord[];
  cashRegisters: CashRegister[];
  cashTransactions: CashTransaction[];
  cashExpenses: CashExpense[];
  pendingInvoices: PendingInvoice[];
  reports: ReportSummary[];
  automations: AutomationTemplate[];
};

const now = new Date().toISOString();
const configuredClinics = getPublicClinics();
const prototypeUsdToCrc = 500;

const initialState: CentralState = {
  clinics: configuredClinics,
  tasks: [],
  events: [],
  roles: [
    {
      id: "platform-admin",
      name: "Admin Plataforma",
      scope: "Global",
      permissions: ["clinicas", "usuarios", "reportes", "automatizaciones"],
      description: "Control total de clinicas, roles y configuracion central."
    },
    {
      id: "clinic-admin",
      name: "Admin Clinica",
      scope: "Clinica",
      permissions: ["agenda", "caja", "personal", "pacientes"],
      description: "Opera una clinica completa y aprueba flujos administrativos."
    },
    {
      id: "medico",
      name: "Medico",
      scope: "Clinica",
      permissions: ["agenda", "historial", "recetas", "aprobaciones"],
      description: "Valida reportes medicos, recetas y horas clinicas."
    },
    {
      id: "cajera",
      name: "Cajera",
      scope: "Caja",
      permissions: ["cierre-diario", "facturas", "recibos"],
      description: "Prepara cierres diarios, semanales y mensuales para contador."
    },
    {
      id: "contador",
      name: "Contador",
      scope: "Finanzas",
      permissions: ["reportes", "cierre-mensual", "auditoria"],
      description: "Recibe cierres verificados y consolida control financiero."
    },
    {
      id: "recepcion",
      name: "Recepcion",
      scope: "Agenda",
      permissions: ["citas", "confirmaciones", "pacientes"],
      description: "Gestiona citas, pacientes y mensajes de confirmacion."
    }
  ],
  staff: [],
  schedules: [],
  serviceCatalog: [],
  appointments: [],
  patients: [],
  cashRegisters: [],
  cashTransactions: [],
  cashExpenses: [],
  pendingInvoices: [],
  reports: [],
  automations: []
};

declare global {
  // eslint-disable-next-line no-var
  var luxAeternaState: CentralState | undefined;
  // eslint-disable-next-line no-var
  var luxAeternaStateHydrated: boolean | undefined;
  // eslint-disable-next-line no-var
  var luxAeternaStateHydratePromise: Promise<CentralState> | undefined;
}

function makeId(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

type LegacyPatientRecord = Partial<PatientRecord> &
  Pick<PatientRecord, "id" | "clinicId" | "name" | "documentId">;

type LegacyStaffMember = Partial<StaffMember> & Pick<StaffMember, "id" | "clinicId" | "name" | "role" | "email">;

type LegacyServiceCatalogItem = Partial<ServiceCatalogItem> &
  Pick<ServiceCatalogItem, "id" | "clinicId" | "name" | "specialty" | "durationMinutes" | "price" | "currency" | "doctorHonorarium">;

type LegacyAppointmentRecord = Partial<AppointmentRecord> &
  Pick<
    AppointmentRecord,
    "id" | "clinicId" | "patientId" | "patientName" | "doctorId" | "doctorName" | "serviceId" | "serviceName" | "startsAt"
  >;

type LegacyCashRegister = Partial<CashRegister> & Pick<CashRegister, "id" | "clinicId" | "period">;

type LegacyCashTransaction = Partial<CashTransaction> &
  Pick<CashTransaction, "id" | "clinicId" | "patientName" | "serviceName" | "method" | "amount">;

type LegacyCashExpense = Partial<CashExpense> & Pick<CashExpense, "id" | "clinicId" | "category" | "description" | "amount">;

type LegacyPendingInvoice = Partial<PendingInvoice> & Pick<PendingInvoice, "id" | "clinicId" | "patientName" | "concept" | "amount">;

type RecoverableCentralState = Partial<CentralState>;

type StoredCentralState = {
  version?: number;
  updatedAt?: string;
  state?: RecoverableCentralState;
};

const persistentStateVersion = 2;

const exampleRecordIds = {
  tasks: ["task-seed-1"],
  events: ["evt-seed-1"],
  staff: ["staff-1", "staff-2", "staff-3", "staff-4"],
  schedules: ["sch-1", "sch-2", "sch-3", "sch-4"],
  serviceCatalog: [
    "svc-consulta-general",
    "svc-control-cardiologia",
    "svc-laboratorio-control",
    "svc-seguimiento-respiratorio"
  ],
  appointments: ["appt-100", "appt-101", "appt-102"],
  patients: ["pat-100", "pat-101", "pat-102"],
  cashRegisters: ["cash-day", "cash-week", "cash-month"],
  cashTransactions: ["pay-100", "pay-101"],
  cashExpenses: ["exp-100", "exp-101"],
  pendingInvoices: ["inv-100", "inv-101"],
  reports: ["rep-1", "rep-2", "rep-3"],
  automations: ["auto-caja-diaria", "auto-agenda-medica", "auto-receta-reporte", "auto-operaciones-semanal"]
} satisfies Partial<Record<keyof CentralState, readonly string[]>>;

function removeExampleRecords(state: RecoverableCentralState) {
  let changed = false;
  const mutableState = state as unknown as Record<string, unknown>;

  Object.entries(exampleRecordIds).forEach(([key, ids]) => {
    const records = mutableState[key];
    if (!Array.isArray(records)) return;

    const filtered = records.filter((record) => !ids.includes(String(record?.id)));
    if (filtered.length !== records.length) {
      mutableState[key] = filtered;
      changed = true;
    }
  });

  return changed;
}

function envIsDisabled(value: string | undefined) {
  return value === "memory" || value === "disabled" || value === "false" || value === "0";
}

function shouldUsePersistentState() {
  const mode = process.env.OPENCLINIC_STATE_STORE ?? process.env.OPENCLINIC_PERSISTENCE ?? "firestore";
  return !envIsDisabled(mode) && isFirebaseAdminConfigured();
}

function stateCollectionName() {
  return process.env.OPENCLINIC_STATE_COLLECTION || "openclinic";
}

function stateDocumentName() {
  return process.env.OPENCLINIC_STATE_DOCUMENT || "central-state";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

async function getPersistentStateRef() {
  const firestore = await getAdminFirestore();
  return firestore.collection(stateCollectionName()).doc(stateDocumentName());
}

function localDateTime(date: Date) {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function addMinutes(value: string, minutes: number) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  date.setMinutes(date.getMinutes() + minutes);
  return localDateTime(date);
}

function appointmentTime(value: string) {
  const timestamp = new Date(value).getTime();
  return Number.isFinite(timestamp) ? timestamp : 0;
}

function crcAmount(value: number | undefined, currency: string | undefined) {
  const amount = value ?? 0;
  return currency === "USD" ? Math.round(amount * prototypeUsdToCrc) : amount;
}

function crcCurrency() {
  return "CRC";
}

function calculateIvaAmount(subtotal: number, ivaRate: number) {
  return Math.round(subtotal * (ivaRate / 100));
}

function normalizeService(service: LegacyServiceCatalogItem): ServiceCatalogItem {
  return {
    ...service,
    price: crcAmount(service.price, service.currency),
    ivaRate: Math.max(0, Math.min(100, Number(service.ivaRate ?? 0))),
    currency: crcCurrency(),
    doctorHonorarium: crcAmount(service.doctorHonorarium, service.currency),
    preparationInstructions: service.preparationInstructions ?? "",
    requiresReportApproval: service.requiresReportApproval ?? true
  };
}

function normalizeStaff(member: LegacyStaffMember): StaffMember {
  const isDoctor = member.role === "medico";
  const sourceCurrency = member.currency ?? "CRC";

  return {
    id: member.id,
    clinicId: member.clinicId,
    name: member.name,
    role: member.role,
    email: member.email,
    phone: member.phone ?? "",
    licenseNumber: member.licenseNumber ?? "",
    specialty: member.specialty ?? (isDoctor ? "Medicina general" : member.role),
    status: member.status ?? "activo",
    verifiedHoursMonth: member.verifiedHoursMonth ?? 0,
    defaultHonorarium: crcAmount(member.defaultHonorarium, sourceCurrency),
    currency: crcCurrency(),
    paymentMethod: member.paymentMethod ?? (isDoctor ? "Transferencia bancaria" : "Planilla"),
    serviceIds: member.serviceIds ?? [],
    signatureLabel: member.signatureLabel ?? (isDoctor ? `${member.name}${member.licenseNumber ? ` - ${member.licenseNumber}` : ""}` : ""),
    reportApprovalEnabled: member.reportApprovalEnabled ?? isDoctor,
    notes: member.notes ?? "",
    updatedAt: member.updatedAt ?? now
  };
}

function normalizePatient(patient: LegacyPatientRecord): PatientRecord {
  const pendingDocuments = patient.pendingDocuments ?? [];
  const reports = patient.reports ?? pendingDocuments.map((documentName, index) => ({
    id: `${patient.id}-report-${index + 1}`,
    title: documentName,
    type: documentName === "recetario" ? "recetario" : "reporte-medico",
    status: "pendiente-aprobacion",
    doctorName: patient.assignedDoctor ?? "Medico pendiente",
    createdAt: patient.updatedAt ?? now,
    summary: `Borrador pendiente de revision medica para ${patient.name}.`,
    prescription: documentName === "recetario" ? "Recetario pendiente de aprobacion humana." : "",
    nextAppointment: patient.nextAppointment ?? "",
    medicalImages: [],
    signedByDoctor: "",
    deliveryChannels: ["email", "whatsapp"]
  } satisfies PatientReport));

  const normalizedReports = reports.map((report) => ({
    ...report,
    summary: report.summary ?? `Borrador pendiente de revision medica para ${patient.name}.`,
    prescription: report.prescription ?? "",
    nextAppointment: report.nextAppointment ?? patient.nextAppointment ?? "",
    medicalImages: report.medicalImages ?? [],
    signedByDoctor: report.signedByDoctor ?? ""
  }));

  return {
    id: patient.id,
    clinicId: patient.clinicId,
    name: patient.name,
    documentId: patient.documentId,
    birthDate: patient.birthDate ?? "",
    sex: patient.sex ?? "otro",
    phone: patient.phone ?? "",
    whatsapp: patient.whatsapp ?? "",
    email: patient.email ?? "",
    address: patient.address ?? "",
    emergencyContact: patient.emergencyContact ?? "",
    insuranceProvider: patient.insuranceProvider ?? "",
    allergies: patient.allergies ?? "",
    chronicConditions: patient.chronicConditions ?? "",
    lastVisit: patient.lastVisit ?? "",
    nextAppointment: patient.nextAppointment ?? "",
    nextService: patient.nextService ?? "",
    assignedDoctor: patient.assignedDoctor ?? "",
    risk: patient.risk ?? "bajo",
    communication: patient.communication ?? { email: Boolean(patient.email), whatsapp: Boolean(patient.whatsapp) },
    pendingDocuments,
    reports: normalizedReports,
    instructions: patient.instructions ?? [],
    doctorApprovalRequired: patient.doctorApprovalRequired ?? normalizedReports.some((report) => report.status === "pendiente-aprobacion"),
    notes: patient.notes ?? "",
    updatedAt: patient.updatedAt ?? now
  };
}

function normalizeAppointment(appointment: LegacyAppointmentRecord): AppointmentRecord {
  const service = initialState.serviceCatalog.find((item) => item.id === appointment.serviceId);
  const startsAt = appointment.startsAt;
  const duration = service?.durationMinutes ?? 30;
  const sourceCurrency = appointment.currency ?? service?.currency ?? "CRC";
  const serviceSubtotal = crcAmount(appointment.serviceSubtotal ?? appointment.price ?? service?.price, sourceCurrency);
  const ivaRate = Math.max(0, Math.min(100, Number(appointment.ivaRate ?? 0)));
  const ivaAmount = crcAmount(appointment.ivaAmount ?? calculateIvaAmount(serviceSubtotal, ivaRate), sourceCurrency);

  return {
    id: appointment.id,
    clinicId: appointment.clinicId,
    patientId: appointment.patientId,
    patientName: appointment.patientName,
    doctorId: appointment.doctorId,
    doctorName: appointment.doctorName,
    serviceId: appointment.serviceId,
    serviceName: appointment.serviceName,
    startsAt,
    endsAt: appointment.endsAt ?? addMinutes(startsAt, duration),
    serviceSubtotal,
    ivaRate,
    ivaAmount,
    price: crcAmount(appointment.price ?? serviceSubtotal + ivaAmount, sourceCurrency),
    currency: crcCurrency(),
    doctorHonorarium: crcAmount(appointment.doctorHonorarium ?? service?.doctorHonorarium, sourceCurrency),
    status: appointment.status ?? "solicitada",
    paymentStatus: appointment.paymentStatus ?? "pendiente",
    reminderChannels: appointment.reminderChannels ?? ["email", "whatsapp"],
    reminderStatus: appointment.reminderStatus ?? "pendiente",
    reportDeliveryStatus: appointment.reportDeliveryStatus ?? "pendiente",
    createdBy: appointment.createdBy ?? "Call Center",
    notes: appointment.notes ?? "",
    updatedAt: appointment.updatedAt ?? now
  };
}

function normalizeCashRegister(register: LegacyCashRegister): CashRegister {
  const sourceCurrency = register.currency ?? "CRC";
  const rawStatus = register.status;
  const status: CashRegister["status"] =
    rawStatus === "abierto" || rawStatus === "listo-contador" || rawStatus === "requiere-revision" || rawStatus === "cerrado"
      ? rawStatus
      : "abierto";

  return {
    id: register.id,
    clinicId: register.clinicId,
    period: register.period,
    revenue: crcAmount(register.revenue, sourceCurrency),
    expenses: crcAmount(register.expenses, sourceCurrency),
    pendingInvoices: register.pendingInvoices ?? 0,
    currency: crcCurrency(),
    status,
    preparedBy: register.preparedBy ?? "Caja",
    updatedAt: register.updatedAt ?? now
  };
}

function normalizeCashTransaction(transaction: LegacyCashTransaction): CashTransaction {
  const sourceCurrency = transaction.currency ?? "CRC";

  return {
    id: transaction.id,
    clinicId: transaction.clinicId,
    appointmentId: transaction.appointmentId,
    patientId: transaction.patientId,
    patientName: transaction.patientName,
    serviceName: transaction.serviceName,
    method: transaction.method,
    amount: crcAmount(transaction.amount, sourceCurrency),
    currency: crcCurrency(),
    status: transaction.status ?? "completado",
    reference: transaction.reference ?? "",
    receivedBy: transaction.receivedBy ?? "Caja",
    paidAt: transaction.paidAt ?? now,
    notes: transaction.notes ?? ""
  };
}

function normalizeCashExpense(expense: LegacyCashExpense): CashExpense {
  const sourceCurrency = expense.currency ?? "CRC";

  return {
    id: expense.id,
    clinicId: expense.clinicId,
    category: expense.category,
    description: expense.description,
    amount: crcAmount(expense.amount, sourceCurrency),
    currency: crcCurrency(),
    method: expense.method ?? "efectivo",
    status: expense.status ?? "registrado",
    vendor: expense.vendor ?? "",
    paidAt: expense.paidAt ?? now,
    notes: expense.notes ?? ""
  };
}

function normalizePendingInvoice(invoice: LegacyPendingInvoice): PendingInvoice {
  const sourceCurrency = invoice.currency ?? "CRC";

  return {
    id: invoice.id,
    clinicId: invoice.clinicId,
    appointmentId: invoice.appointmentId,
    patientId: invoice.patientId,
    patientName: invoice.patientName,
    concept: invoice.concept,
    amount: crcAmount(invoice.amount, sourceCurrency),
    currency: crcCurrency(),
    dueDate: invoice.dueDate ?? now.slice(0, 10),
    status: invoice.status ?? "pendiente",
    notes: invoice.notes ?? ""
  };
}

function findAppointmentConflicts(state: CentralState, appointment: AppointmentRecord) {
  const startsAt = appointmentTime(appointment.startsAt);
  const endsAt = appointmentTime(appointment.endsAt);
  if (!startsAt || !endsAt) return [];

  return state.appointments.filter((candidate) => {
    if (candidate.id === appointment.id || candidate.clinicId !== appointment.clinicId) return false;
    if (candidate.doctorId !== appointment.doctorId || candidate.status === "cancelada") return false;
    const candidateStartsAt = appointmentTime(candidate.startsAt);
    const candidateEndsAt = appointmentTime(candidate.endsAt);
    return startsAt < candidateEndsAt && endsAt > candidateStartsAt;
  });
}

function dateAt(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? new Date() : date;
}

function isSameDay(left: Date, right: Date) {
  return left.getFullYear() === right.getFullYear() && left.getMonth() === right.getMonth() && left.getDate() === right.getDate();
}

function isSameMonth(left: Date, right: Date) {
  return left.getFullYear() === right.getFullYear() && left.getMonth() === right.getMonth();
}

function isInsidePeriod(value: string, period: CashRegister["period"], anchor = new Date()) {
  const date = dateAt(value);
  if (period === "diario") return isSameDay(date, anchor);
  if (period === "semanal") {
    const diff = anchor.getTime() - date.getTime();
    return diff >= 0 && diff <= 7 * 24 * 60 * 60 * 1000;
  }
  return isSameMonth(date, anchor);
}

function recalculateCashRegisters(state: CentralState, clinicId: string) {
  const periods: CashRegister["period"][] = ["diario", "semanal", "mensual"];
  const timestamp = new Date().toISOString();

  periods.forEach((period) => {
    const revenue = state.cashTransactions
      .filter((transaction) => transaction.clinicId === clinicId && transaction.status === "completado" && isInsidePeriod(transaction.paidAt, period))
      .reduce((total, transaction) => total + transaction.amount, 0);
    const expenses = state.cashExpenses
      .filter((expense) => expense.clinicId === clinicId && expense.status !== "pendiente" && isInsidePeriod(expense.paidAt, period))
      .reduce((total, expense) => total + expense.amount, 0);
    const pendingInvoices = state.pendingInvoices.filter((invoice) => invoice.clinicId === clinicId && invoice.status === "pendiente").length;
    const register = state.cashRegisters.find((item) => item.clinicId === clinicId && item.period === period);

    if (register) {
      const nextStatus =
        register.status === "cerrado"
          ? "cerrado"
          : pendingInvoices > 0
            ? "requiere-revision"
            : register.status === "listo-contador"
              ? "listo-contador"
              : "abierto";
      Object.assign(register, {
        revenue,
        expenses,
        pendingInvoices,
        currency: "CRC",
        status: nextStatus,
        updatedAt: timestamp
      });
    } else {
      state.cashRegisters.push({
        id: makeId("cash"),
        clinicId,
        period,
        revenue,
        expenses,
        pendingInvoices,
        currency: "CRC",
        status: "abierto",
        preparedBy: "Caja",
        updatedAt: timestamp
      });
    }
  });

  const accountantReport = state.reports.find((report) => report.clinicId === clinicId && report.id === "rep-1");
  const monthly = state.cashRegisters.find((register) => register.clinicId === clinicId && register.period === "mensual");
  if (accountantReport && monthly) {
    accountantReport.updatedAt = timestamp;
    accountantReport.status =
      monthly.status === "cerrado" || monthly.status === "listo-contador"
        ? "listo"
        : monthly.pendingInvoices > 0
          ? "requiere-aprobacion"
          : "pendiente";
    accountantReport.metrics = [
      { label: "Ingresos", value: new Intl.NumberFormat("es-CR", { style: "currency", currency: "CRC", maximumFractionDigits: 0 }).format(monthly.revenue) },
      { label: "Gastos", value: new Intl.NumberFormat("es-CR", { style: "currency", currency: "CRC", maximumFractionDigits: 0 }).format(monthly.expenses) },
      { label: "Pendientes", value: String(monthly.pendingInvoices) }
    ];
  }
}

function ensureStateShape(state: RecoverableCentralState): CentralState {
  state.clinics ??= structuredClone(initialState.clinics);
  state.tasks ??= structuredClone(initialState.tasks);
  state.events ??= structuredClone(initialState.events);
  state.roles ??= structuredClone(initialState.roles);
  state.staff ??= structuredClone(initialState.staff);
  state.schedules ??= structuredClone(initialState.schedules);
  state.serviceCatalog ??= structuredClone(initialState.serviceCatalog);
  state.appointments ??= structuredClone(initialState.appointments);
  state.patients ??= structuredClone(initialState.patients);
  state.cashRegisters ??= structuredClone(initialState.cashRegisters);
  state.cashTransactions ??= structuredClone(initialState.cashTransactions);
  state.cashExpenses ??= structuredClone(initialState.cashExpenses);
  state.pendingInvoices ??= structuredClone(initialState.pendingInvoices);
  state.reports ??= structuredClone(initialState.reports);
  state.automations ??= structuredClone(initialState.automations);
  removeExampleRecords(state);
  state.clinics = state.clinics.map((clinic) => ({ id: clinic.id, name: clinic.name, region: clinic.region }));
  // Remove legacy node records when loading state previously stored in Firestore.
  state.tasks = state.tasks
    .filter((task) => String(task.intent) !== "sync" && String(task.status) !== "sent-local")
    .map((task) => ({
      ...task,
      intent: String(task.intent) === "gestion-local" ? "operaciones" : task.intent
    }));
  state.events = state.events.filter(
    (event) =>
      !/^(local\.|node\.|sync\.)/i.test(event.type) &&
      !/openclaw|docker|nodo local|cola central preparada|sincronizacion local|ejecucion local|gateway/i.test(event.message)
  );
  state.automations = state.automations
    .filter((template) => String(template.intent) !== "sync")
    .map((template) => ({
      ...template,
      intent: String(template.intent) === "gestion-local" ? "operaciones" : template.intent
    }));
  configuredClinics.forEach((clinic) => {
    if (!state.clinics?.some((item) => item.id === clinic.id)) {
      state.clinics?.push(structuredClone(clinic));
    }
  });
  state.serviceCatalog = state.serviceCatalog.map((service) => normalizeService(service));
  state.staff = state.staff.map((member) => normalizeStaff(member));
  state.patients = state.patients.map((patient) => normalizePatient(patient));
  state.appointments = state.appointments.map((appointment) => normalizeAppointment(appointment));
  state.cashRegisters = state.cashRegisters.map((register) => normalizeCashRegister(register));
  state.cashTransactions = state.cashTransactions.map((transaction) => normalizeCashTransaction(transaction));
  state.cashExpenses = state.cashExpenses.map((expense) => normalizeCashExpense(expense));
  state.pendingInvoices = state.pendingInvoices.map((invoice) => normalizePendingInvoice(invoice));
  return state as CentralState;
}

function compactTaskResult(result: unknown): unknown {
  if (!isRecord(result)) return result;

  const nestedResult = isRecord(result.result) ? result.result : {};
  return {
    ok: result.ok,
    warning: result.warning,
    error: result.error,
    note: result.note,
    summary: typeof result.summary === "string" ? result.summary : nestedResult.summary,
    playbook: result.playbook ?? nestedResult.playbook,
    dataSource: result.dataSource ?? nestedResult.dataSource,
    modelRunError: result.modelRunError ?? nestedResult.modelRunError
  };
}

function trimStateForPersistence(state: CentralState) {
  state.tasks = state.tasks.slice(0, 60).map((task) => ({
    ...task,
    result: compactTaskResult(task.result)
  }));
  state.events = state.events.slice(0, 180);
  return state;
}

export function getState() {
  if (!globalThis.luxAeternaState) {
    globalThis.luxAeternaState = structuredClone(initialState);
  }

  return ensureStateShape(globalThis.luxAeternaState);
}

export async function hydrateState() {
  if (globalThis.luxAeternaStateHydrated) return getState();

  if (!shouldUsePersistentState()) {
    globalThis.luxAeternaStateHydrated = true;
    return getState();
  }

  if (!globalThis.luxAeternaStateHydratePromise) {
    globalThis.luxAeternaStateHydratePromise = (async () => {
      const ref = await getPersistentStateRef();
      const snapshot = await ref.get();
      const data = snapshot.data() as StoredCentralState | undefined;
      const storedState = isRecord(data?.state)
        ? data.state
        : isRecord(data)
          ? (data as RecoverableCentralState)
          : undefined;

      if (snapshot.exists && storedState) {
        const migrationCheck = structuredClone(storedState) as RecoverableCentralState;
        const needsMigration = removeExampleRecords(migrationCheck) || data?.version !== persistentStateVersion;

        if (needsMigration) {
          globalThis.luxAeternaState = await ref.firestore.runTransaction(async (transaction) => {
            const latestSnapshot = await transaction.get(ref);
            const latestData = latestSnapshot.data() as StoredCentralState | undefined;
            const latestState = isRecord(latestData?.state)
              ? (latestData.state as RecoverableCentralState)
              : isRecord(latestData)
                ? (latestData as RecoverableCentralState)
                : structuredClone(initialState);

            removeExampleRecords(latestState);
            const cleanState = ensureStateShape(latestState);
            transaction.set(ref, {
              version: persistentStateVersion,
              updatedAt: new Date().toISOString(),
              state: trimStateForPersistence(cleanState)
            });
            return cleanState;
          });
        } else {
          globalThis.luxAeternaState = ensureStateShape(structuredClone(storedState) as RecoverableCentralState);
        }
        globalThis.luxAeternaStateHydrated = true;
        return getState();
      }

      const state = trimStateForPersistence(getState());
      await ref.set({
        version: persistentStateVersion,
        updatedAt: new Date().toISOString(),
        state
      });
      globalThis.luxAeternaStateHydrated = true;
      return state;
    })().catch((error) => {
      globalThis.luxAeternaStateHydratePromise = undefined;
      globalThis.luxAeternaStateHydrated = false;
      console.error("[openclinic] No se pudo cargar el estado persistente.", error);
      throw error;
    });
  }

  return globalThis.luxAeternaStateHydratePromise;
}

export async function persistState() {
  if (!shouldUsePersistentState()) {
    globalThis.luxAeternaStateHydrated = true;
    return getState();
  }

  if (!globalThis.luxAeternaStateHydrated) {
    await hydrateState();
  }

  const state = trimStateForPersistence(getState());
  const ref = await getPersistentStateRef();
  await ref.set({
    version: persistentStateVersion,
    updatedAt: new Date().toISOString(),
    state
  });

  return state;
}

export function getStateForAccess(access: {
  allClinics: boolean;
  clinicIds: string[];
  role?: string;
  patientLinks?: { clinicId: string; patientId: string }[];
}) {
  const state = getState();
  if (access.role === "patient") {
    const patientIdsByClinic = new Map<string, Set<string>>();
    (access.patientLinks ?? []).forEach(({ clinicId, patientId }) => {
      const patientIds = patientIdsByClinic.get(clinicId) ?? new Set<string>();
      patientIds.add(patientId);
      patientIdsByClinic.set(clinicId, patientIds);
    });
    const clinicIds = new Set(patientIdsByClinic.keys());
    const patients = state.patients
      .filter((patient) => patientIdsByClinic.get(patient.clinicId)?.has(patient.id))
      .map((patient) => ({
        ...patient,
        pendingDocuments: [],
        reports: patient.reports.filter((report) => report.status === "aprobado" || report.status === "enviado"),
        instructions: patient.instructions.filter((instruction) => instruction.status === "aprobado" || instruction.status === "enviado"),
        notes: "",
        doctorApprovalRequired: false
      }));

    return {
      clinics: state.clinics.filter((clinic) => clinicIds.has(clinic.id)),
      tasks: [],
      events: [],
      roles: [],
      staff: state.staff.filter((member) => clinicIds.has(member.clinicId)),
      schedules: state.schedules.filter((schedule) => clinicIds.has(schedule.clinicId)),
      serviceCatalog: state.serviceCatalog.filter((service) => clinicIds.has(service.clinicId)),
      appointments: state.appointments.filter((appointment) => patientIdsByClinic.get(appointment.clinicId)?.has(appointment.patientId)),
      patients,
      cashRegisters: [],
      cashTransactions: [],
      cashExpenses: [],
      pendingInvoices: [],
      reports: [],
      automations: []
    };
  }

  if (access.allClinics) return state;

  const allowed = new Set(access.clinicIds);
  const clinics = state.clinics.filter((clinic) => allowed.has(clinic.id));
  const existingClinicIds = new Set(clinics.map((clinic) => clinic.id));
  const claimClinics = access.clinicIds
    .filter((clinicId) => !existingClinicIds.has(clinicId))
    .map((clinicId) => getPublicClinic(clinicId))
    .filter((clinic): clinic is Clinic => Boolean(clinic));

  return {
    clinics: [...clinics, ...claimClinics],
    tasks: state.tasks.filter((task) => allowed.has(task.clinicId)),
    events: state.events.filter((event) => allowed.has(event.clinicId)),
    roles: state.roles,
    staff: state.staff.filter((item) => allowed.has(item.clinicId)),
    schedules: state.schedules.filter((item) => allowed.has(item.clinicId)),
    serviceCatalog: state.serviceCatalog.filter((item) => allowed.has(item.clinicId)),
    appointments: state.appointments.filter((item) => allowed.has(item.clinicId)),
    patients: state.patients.filter((item) => allowed.has(item.clinicId)),
    cashRegisters: state.cashRegisters.filter((item) => allowed.has(item.clinicId)),
    cashTransactions: state.cashTransactions.filter((item) => allowed.has(item.clinicId)),
    cashExpenses: state.cashExpenses.filter((item) => allowed.has(item.clinicId)),
    pendingInvoices: state.pendingInvoices.filter((item) => allowed.has(item.clinicId)),
    reports: state.reports.filter((item) => allowed.has(item.clinicId)),
    automations: state.automations.filter((item) => allowed.has(item.clinicId))
  };
}

export function upsertClinic(input: Clinic) {
  const state = getState();
  const existing = state.clinics.findIndex((clinic) => clinic.id === input.id);
  if (existing >= 0) state.clinics[existing] = input;
  else state.clinics.unshift(input);
  return input;
}

export function createTask(input: Omit<AutomationTask, "id" | "status" | "createdAt">) {
  const state = getState();
  const task: AutomationTask = {
    ...input,
    id: `task-${Date.now()}`,
    status: "queued",
    createdAt: new Date().toISOString()
  };

  state.tasks.unshift(task);
  state.events.unshift({
    id: `evt-${Date.now()}`,
    clinicId: input.clinicId,
    type: "central.task.created",
    message: `Tarea ${task.intent} creada para ejecucion central.`,
    at: task.createdAt
  });

  return task;
}

export function upsertPatient(input: PatientUpsertInput) {
  const state = getState();
  const timestamp = new Date().toISOString();
  const normalized = normalizePatient({
    ...input,
    id: input.id ?? makeId("pat"),
    updatedAt: timestamp
  });
  const index = state.patients.findIndex((patient) => patient.id === normalized.id);

  if (index >= 0) {
    state.patients[index] = normalized;
  } else {
    state.patients.unshift(normalized);
  }

  state.events.unshift({
    id: makeId("evt"),
    clinicId: normalized.clinicId,
    type: index >= 0 ? "patient.updated" : "patient.created",
    message: `${normalized.name} ${index >= 0 ? "actualizado" : "ingresado"} en el perfil de pacientes.`,
    at: timestamp
  });

  return normalized;
}

export function upsertService(input: ServiceCatalogUpsertInput) {
  const state = getState();
  const timestamp = new Date().toISOString();
  const normalized = normalizeService({
    ...input,
    id: input.id ?? makeId("svc")
  });
  const index = state.serviceCatalog.findIndex((service) => service.id === normalized.id);
  const previous = index >= 0 ? state.serviceCatalog[index] : undefined;

  if (index >= 0) {
    state.serviceCatalog[index] = normalized;
  } else {
    state.serviceCatalog.unshift(normalized);
  }

  const ivaAmount = calculateIvaAmount(normalized.price, normalized.ivaRate);
  state.appointments.forEach((appointment) => {
    const isEditableFutureAppointment =
      appointment.serviceId === normalized.id &&
      appointment.clinicId === normalized.clinicId &&
      appointment.paymentStatus === "pendiente" &&
      appointment.status !== "completada" &&
      appointment.status !== "cancelada";
    if (!isEditableFutureAppointment) return;

    appointment.serviceName = normalized.name;
    appointment.serviceSubtotal = normalized.price;
    appointment.ivaRate = normalized.ivaRate;
    appointment.ivaAmount = ivaAmount;
    appointment.price = normalized.price + ivaAmount;
    appointment.currency = normalized.currency;
    appointment.doctorHonorarium = normalized.doctorHonorarium;
    appointment.updatedAt = timestamp;
  });

  if (previous && previous.name !== normalized.name) {
    state.patients.forEach((patient) => {
      if (patient.clinicId === normalized.clinicId && patient.nextService === previous.name) {
        patient.nextService = normalized.name;
        patient.updatedAt = timestamp;
      }
    });
  }

  state.events.unshift({
    id: makeId("evt"),
    clinicId: normalized.clinicId,
    type: index >= 0 ? "service.updated" : "service.created",
    message: `${normalized.name} ${index >= 0 ? "actualizado" : "agregado"} en el catalogo de servicios.`,
    at: timestamp
  });

  return normalized;
}

export function deleteService(clinicId: string, serviceId: string) {
  const state = getState();
  const service = state.serviceCatalog.find((item) => item.id === serviceId && item.clinicId === clinicId);
  if (!service) return undefined;

  state.serviceCatalog = state.serviceCatalog.filter((item) => item.id !== serviceId || item.clinicId !== clinicId);
  state.staff.forEach((member) => {
    if (member.clinicId === clinicId) {
      member.serviceIds = member.serviceIds.filter((id) => id !== serviceId);
    }
  });
  state.events.unshift({
    id: makeId("evt"),
    clinicId,
    type: "service.deleted",
    message: `${service.name} eliminado del catalogo. Las citas historicas conservaron sus importes.`,
    at: new Date().toISOString()
  });

  return service;
}

export function upsertAppointment(input: AppointmentUpsertInput) {
  const state = getState();
  const timestamp = new Date().toISOString();
  const service = state.serviceCatalog.find((item) => item.id === input.serviceId);
  const patient = state.patients.find((item) => item.id === input.patientId);
  const serviceSubtotal = input.serviceSubtotal ?? service?.price ?? input.price ?? 0;
  const ivaRate = input.ivaRate ?? service?.ivaRate ?? 0;
  const ivaAmount = input.ivaAmount ?? calculateIvaAmount(serviceSubtotal, ivaRate);
  const normalized = normalizeAppointment({
    ...input,
    id: input.id ?? makeId("appt"),
    patientName: patient?.name ?? input.patientName,
    serviceName: service?.name ?? input.serviceName,
    serviceSubtotal,
    ivaRate,
    ivaAmount,
    price: input.price ?? serviceSubtotal + ivaAmount,
    currency: input.currency || service?.currency || "CRC",
    doctorHonorarium: input.doctorHonorarium ?? service?.doctorHonorarium ?? 0,
    endsAt: input.endsAt || addMinutes(input.startsAt, service?.durationMinutes ?? 30),
    updatedAt: timestamp
  });
  const index = state.appointments.findIndex((appointment) => appointment.id === normalized.id);
  const conflicts = findAppointmentConflicts(state, normalized);

  if (index >= 0) {
    state.appointments[index] = normalized;
  } else {
    state.appointments.unshift(normalized);
  }

  if (patient) {
    patient.nextAppointment = normalized.startsAt.replace("T", " ");
    patient.nextService = normalized.serviceName;
    patient.assignedDoctor = normalized.doctorName;
    patient.updatedAt = timestamp;
  }

  state.events.unshift({
    id: makeId("evt"),
    clinicId: normalized.clinicId,
    type: conflicts.length > 0 ? "appointment.conflict.detected" : index >= 0 ? "appointment.updated" : "appointment.created",
    message:
      conflicts.length > 0
        ? `${normalized.doctorName} tiene conflicto de agenda para ${normalized.startsAt}.`
        : `${normalized.patientName} ${index >= 0 ? "actualizado" : "agendado"} para ${normalized.serviceName}.`,
    at: timestamp
  });

  return { appointment: normalized, conflicts };
}

export function upsertStaff(input: StaffUpsertInput) {
  const state = getState();
  const timestamp = new Date().toISOString();
  const normalized = normalizeStaff({
    ...input,
    id: input.id ?? makeId("staff"),
    updatedAt: timestamp
  });
  const index = state.staff.findIndex((member) => member.id === normalized.id);
  const previousName = index >= 0 ? state.staff[index].name : undefined;

  if (index >= 0) {
    state.staff[index] = normalized;
  } else {
    state.staff.unshift(normalized);
  }

  if (previousName && previousName !== normalized.name) {
    state.schedules.forEach((schedule) => {
      if (schedule.doctorId === normalized.id) schedule.doctorName = normalized.name;
    });
    state.appointments.forEach((appointment) => {
      if (appointment.doctorId === normalized.id) appointment.doctorName = normalized.name;
    });
    state.patients.forEach((patient) => {
      patient.reports.forEach((report) => {
        if (report.doctorName === previousName) report.doctorName = normalized.name;
      });
    });
  }

  state.events.unshift({
    id: makeId("evt"),
    clinicId: normalized.clinicId,
    type: index >= 0 ? "staff.updated" : "staff.created",
    message: `${normalized.name} ${index >= 0 ? "actualizado" : "agregado"} en personal medico.`,
    at: timestamp
  });

  return normalized;
}

export function replaceDoctorSchedules(doctorId: string, schedules: DoctorScheduleUpsertInput[]) {
  const state = getState();
  const doctor = state.staff.find((member) => member.id === doctorId);
  if (!doctor) return [];

  const timestamp = new Date().toISOString();
  state.schedules = state.schedules.filter((schedule) => schedule.doctorId !== doctorId);
  const normalizedSchedules: DoctorSchedule[] = schedules.map((schedule) => ({
    ...schedule,
    id: schedule.id || makeId("sch"),
    clinicId: doctor.clinicId,
    doctorId,
    doctorName: doctor.name,
    specialty: schedule.specialty || doctor.specialty
  }));

  state.schedules.unshift(...normalizedSchedules);
  state.events.unshift({
    id: makeId("evt"),
    clinicId: doctor.clinicId,
    type: "doctor.schedules.updated",
    message: `Horarios de ${doctor.name} actualizados para agenda y pagos.`,
    at: timestamp
  });

  return normalizedSchedules;
}

export function approvePatientReport(input: {
  clinicId: string;
  patientId: string;
  reportId: string;
  doctorId: string;
  deliveryChannels: ("email" | "whatsapp")[];
}) {
  const state = getState();
  const timestamp = new Date().toISOString();
  const patient = state.patients.find((item) => item.id === input.patientId && item.clinicId === input.clinicId);
  const doctor = state.staff.find((item) => item.id === input.doctorId && item.clinicId === input.clinicId);
  const report = patient?.reports.find((item) => item.id === input.reportId);
  if (!patient || !doctor || !report) return undefined;

  report.status = "aprobado";
  report.approvedAt = timestamp;
  report.doctorName = doctor.name;
  report.signedByDoctor = doctor.signatureLabel || doctor.name;
  report.deliveryChannels = input.deliveryChannels;
  patient.pendingDocuments = patient.pendingDocuments.filter((documentName) => documentName !== report.type && documentName !== report.title);
  patient.doctorApprovalRequired = patient.reports.some((item) => item.status === "pendiente-aprobacion");
  patient.updatedAt = timestamp;

  state.appointments.forEach((appointment) => {
    if (appointment.patientId === patient.id && appointment.doctorId === doctor.id && appointment.reportDeliveryStatus === "aprobacion-medica") {
      appointment.reportDeliveryStatus = "listo-envio";
      appointment.updatedAt = timestamp;
    }
  });

  state.events.unshift({
    id: makeId("evt"),
    clinicId: input.clinicId,
    type: "doctor.report.approved",
    message: `${doctor.name} aprobo ${report.title} para ${patient.name}.`,
    at: timestamp
  });

  return { patient, report, doctor };
}

export function updatePatientReportDraft(input: {
  clinicId: string;
  patientId: string;
  reportId: string;
  doctorId: string;
  title: string;
  summary: string;
  prescription: string;
  nextAppointment: string;
  medicalImages: string[];
  deliveryChannels: ("email" | "whatsapp")[];
}) {
  const state = getState();
  const timestamp = new Date().toISOString();
  const patient = state.patients.find((item) => item.id === input.patientId && item.clinicId === input.clinicId);
  const doctor = state.staff.find((item) => item.id === input.doctorId && item.clinicId === input.clinicId);
  if (!patient || !doctor) return undefined;

  let report = patient.reports.find((item) => item.id === input.reportId);
  if (!report) {
    report = {
      id: makeId("rep"),
      title: input.title.trim() || "Reporte post-consulta",
      type: "reporte-medico",
      status: "borrador",
      doctorName: doctor.name,
      createdAt: timestamp,
      summary: "",
      prescription: "",
      nextAppointment: patient.nextAppointment,
      medicalImages: [],
      signedByDoctor: "",
      deliveryChannels: input.deliveryChannels.length > 0 ? input.deliveryChannels : ["email"]
    };
    patient.reports.unshift(report);
  }

  report.title = input.title.trim() || report.title;
  report.summary = input.summary.trim();
  report.prescription = input.prescription.trim();
  report.nextAppointment = input.nextAppointment.trim();
  report.medicalImages = input.medicalImages.map((item) => item.trim()).filter(Boolean);
  report.deliveryChannels = input.deliveryChannels.length > 0 ? input.deliveryChannels : ["email"];
  report.doctorName = doctor.name;
  report.status = "pendiente-aprobacion";
  report.signedByDoctor = "";
  delete report.approvedAt;

  patient.doctorApprovalRequired = true;
  patient.pendingDocuments = Array.from(new Set([...patient.pendingDocuments, report.type]));
  patient.updatedAt = timestamp;

  state.events.unshift({
    id: makeId("evt"),
    clinicId: input.clinicId,
    type: "doctor.report.dictated",
    message: `${doctor.name} guardo dictado medico para ${patient.name}.`,
    at: timestamp
  });

  return { patient, report, doctor };
}

export function upsertCashTransaction(input: CashTransactionInput) {
  const state = getState();
  const transaction = normalizeCashTransaction({
    ...input,
    id: input.id ?? makeId("pay"),
    currency: "CRC"
  });
  const index = state.cashTransactions.findIndex((item) => item.id === transaction.id);

  if (index >= 0) {
    state.cashTransactions[index] = transaction;
  } else {
    state.cashTransactions.unshift(transaction);
  }

  if (transaction.status === "completado" && transaction.appointmentId) {
    const appointment = state.appointments.find((item) => item.id === transaction.appointmentId && item.clinicId === transaction.clinicId);
    if (appointment) {
      const serviceSubtotal =
        appointment.ivaRate > 0 ? Math.round(transaction.amount / (1 + appointment.ivaRate / 100)) : transaction.amount;
      appointment.paymentStatus = "pagado";
      appointment.serviceSubtotal = serviceSubtotal;
      appointment.ivaAmount = transaction.amount - serviceSubtotal;
      appointment.price = transaction.amount;
      appointment.currency = "CRC";
      appointment.updatedAt = new Date().toISOString();
    }

    state.pendingInvoices.forEach((invoice) => {
      if (invoice.appointmentId === transaction.appointmentId && invoice.clinicId === transaction.clinicId) {
        invoice.status = "pagada";
      }
    });
  }

  recalculateCashRegisters(state, transaction.clinicId);
  state.events.unshift({
    id: makeId("evt"),
    clinicId: transaction.clinicId,
    type: "cash.payment.registered",
    message: `Pago ${transaction.status} registrado por ${transaction.patientName} via ${transaction.method}.`,
    at: new Date().toISOString()
  });

  return transaction;
}

export function upsertCashRegister(input: CashRegisterInput) {
  const state = getState();
  const timestamp = new Date().toISOString();
  const normalized = normalizeCashRegister({
    ...input,
    id: input.id ?? makeId("cash"),
    updatedAt: timestamp
  });
  const index = state.cashRegisters.findIndex(
    (item) => item.id === normalized.id || (item.clinicId === normalized.clinicId && item.period === normalized.period)
  );

  if (index >= 0) {
    state.cashRegisters[index] = normalized;
  } else {
    state.cashRegisters.unshift(normalized);
  }

  const report = state.reports.find((item) => item.clinicId === normalized.clinicId && item.id === "rep-1");
  if (report && normalized.period === "mensual") {
    report.status = normalized.status === "cerrado" || normalized.status === "listo-contador" ? "listo" : "requiere-aprobacion";
    report.updatedAt = timestamp;
  }

  state.events.unshift({
    id: makeId("evt"),
    clinicId: normalized.clinicId,
    type: "cash.close.updated",
    message: `Cierre ${normalized.period} marcado como ${normalized.status}.`,
    at: timestamp
  });

  return normalized;
}

export function upsertCashExpense(input: CashExpenseInput) {
  const state = getState();
  const expense = normalizeCashExpense({
    ...input,
    id: input.id ?? makeId("exp"),
    currency: "CRC"
  });
  const index = state.cashExpenses.findIndex((item) => item.id === expense.id);

  if (index >= 0) {
    state.cashExpenses[index] = expense;
  } else {
    state.cashExpenses.unshift(expense);
  }

  recalculateCashRegisters(state, expense.clinicId);
  state.events.unshift({
    id: makeId("evt"),
    clinicId: expense.clinicId,
    type: "cash.expense.registered",
    message: `Gasto registrado: ${expense.description}.`,
    at: new Date().toISOString()
  });

  return expense;
}

export function upsertPendingInvoice(input: PendingInvoiceInput) {
  const state = getState();
  const invoice = normalizePendingInvoice({
    ...input,
    id: input.id ?? makeId("inv"),
    currency: "CRC"
  });
  const index = state.pendingInvoices.findIndex((item) => item.id === invoice.id);

  if (index >= 0) {
    state.pendingInvoices[index] = invoice;
  } else {
    state.pendingInvoices.unshift(invoice);
  }

  recalculateCashRegisters(state, invoice.clinicId);
  state.events.unshift({
    id: makeId("evt"),
    clinicId: invoice.clinicId,
    type: "cash.invoice.registered",
    message: `Factura pendiente registrada para ${invoice.patientName}.`,
    at: new Date().toISOString()
  });

  return invoice;
}

export function patchTask(taskId: string, patch: Partial<AutomationTask>) {
  const state = getState();
  const task = state.tasks.find((item) => item.id === taskId);
  if (!task) return undefined;
  Object.assign(task, patch);
  return task;
}

export function patchClinic(clinicId: string, patch: Partial<Clinic>) {
  const state = getState();
  const clinic = state.clinics.find((item) => item.id === clinicId);
  if (!clinic) return undefined;
  Object.assign(clinic, patch);
  return clinic;
}

export function addEvent(event: Omit<EventLog, "id" | "at"> & { at?: string }) {
  const state = getState();
  const fullEvent: EventLog = {
    ...event,
    id: `evt-${Date.now()}-${Math.random().toString(16).slice(2)}`,
    at: event.at ?? new Date().toISOString()
  };

  state.events.unshift(fullEvent);
  return fullEvent;
}
