import { NextResponse } from "next/server";
import { z } from "zod";
import { AstraApiError, runAstraTask } from "@/lib/astra";
import type { AstraTaskInput } from "@/lib/astra";
import { addEvent, createTask, getState, hydrateState, patchTask, persistState } from "@/lib/data";
import type {
  AppointmentRecord,
  CashExpense,
  CashRegister,
  CashTransaction,
  PendingInvoice,
  PatientInstruction,
  PatientRecord,
  PatientReport,
  ReportSummary,
  ServiceCatalogItem,
  StaffMember
} from "@/lib/data";
import { canAccessClinic, requireAuthenticatedUser } from "@/lib/firebase-admin";

const taskSchema = z.object({
  clinicId: z.string().min(1),
  intent: z.enum(["agenda", "correos", "contabilidad", "historial", "gestion-local", "sync"]),
  priority: z.enum(["normal", "alta", "critica"]).default("normal"),
  prompt: z.string().min(8).max(2000)
});

export const maxDuration = 60;

function compactPatientReport(report: PatientReport) {
  return {
    type: report.type,
    status: report.status,
    createdAt: report.createdAt,
    approvedAt: report.approvedAt
  };
}

function compactInstruction(instruction: PatientInstruction) {
  return {
    category: instruction.category,
    status: instruction.status,
    scheduledFor: instruction.scheduledFor
  };
}

function compactPatient(patient: PatientRecord) {
  return {
    id: patient.id,
    clinicId: patient.clinicId,
    name: patient.name,
    nextAppointment: patient.nextAppointment,
    pendingDocumentCount: patient.pendingDocuments.length,
    reports: patient.reports.slice(0, 6).map(compactPatientReport),
    instructions: patient.instructions.slice(0, 8).map(compactInstruction),
    doctorApprovalRequired: patient.doctorApprovalRequired
  };
}

function compactAppointment(appointment: AppointmentRecord) {
  return {
    id: appointment.id,
    clinicId: appointment.clinicId,
    patientId: appointment.patientId,
    doctorId: appointment.doctorId,
    serviceId: appointment.serviceId,
    startsAt: appointment.startsAt,
    endsAt: appointment.endsAt,
    price: appointment.price,
    currency: appointment.currency,
    doctorHonorarium: appointment.doctorHonorarium,
    status: appointment.status,
    paymentStatus: appointment.paymentStatus,
    reminderStatus: appointment.reminderStatus,
    reportDeliveryStatus: appointment.reportDeliveryStatus
  };
}

function compactStaff(member: StaffMember) {
  return {
    id: member.id,
    clinicId: member.clinicId,
    role: member.role,
    specialty: member.specialty,
    status: member.status,
    verifiedHoursMonth: member.verifiedHoursMonth,
    defaultHonorarium: member.defaultHonorarium,
    currency: member.currency,
    reportApprovalEnabled: member.reportApprovalEnabled
  };
}

function compactService(service: ServiceCatalogItem) {
  return {
    id: service.id,
    clinicId: service.clinicId,
    specialty: service.specialty,
    durationMinutes: service.durationMinutes,
    price: service.price,
    ivaRate: service.ivaRate,
    currency: service.currency,
    doctorHonorarium: service.doctorHonorarium,
    requiresReportApproval: service.requiresReportApproval
  };
}

function compactPayment(payment: CashTransaction) {
  return {
    id: payment.id,
    clinicId: payment.clinicId,
    appointmentId: payment.appointmentId,
    patientId: payment.patientId,
    method: payment.method,
    amount: payment.amount,
    currency: payment.currency,
    status: payment.status,
    paidAt: payment.paidAt
  };
}

function compactExpense(expense: CashExpense) {
  return {
    id: expense.id,
    clinicId: expense.clinicId,
    category: expense.category,
    amount: expense.amount,
    currency: expense.currency,
    method: expense.method,
    status: expense.status,
    paidAt: expense.paidAt
  };
}

function compactInvoice(invoice: PendingInvoice) {
  return {
    id: invoice.id,
    clinicId: invoice.clinicId,
    appointmentId: invoice.appointmentId,
    patientId: invoice.patientId,
    amount: invoice.amount,
    currency: invoice.currency,
    dueDate: invoice.dueDate,
    status: invoice.status
  };
}

function compactCashRegister(register: CashRegister) {
  return {
    id: register.id,
    clinicId: register.clinicId,
    period: register.period,
    revenue: register.revenue,
    expenses: register.expenses,
    pendingInvoices: register.pendingInvoices,
    currency: register.currency,
    status: register.status,
    updatedAt: register.updatedAt
  };
}

function compactReportSummary(report: ReportSummary) {
  return {
    id: report.id,
    clinicId: report.clinicId,
    ownerRole: report.ownerRole,
    status: report.status,
    updatedAt: report.updatedAt
  };
}

function buildAstraExecutionContext(clinicId: string, intent: AstraTaskInput["intent"], prompt: string) {
  const state = getState();
  const byClinic = <T extends { clinicId: string }>(items: T[]) => items.filter((item) => item.clinicId === clinicId);
  const rawPatients = byClinic(state.patients);
  const matchedPatients = rawPatients.filter((patient) =>
    [patient.name, patient.documentId, patient.id].some((value) => value && prompt.toLowerCase().includes(value.toLowerCase()))
  );
  const clinicallyRelevantPatients = matchedPatients.length
    ? matchedPatients
    : rawPatients.filter((patient) => patient.pendingDocuments.length || patient.reports.some((report) => report.status === "pendiente-aprobacion"));

  const selected = {
    source: "openclinic-central",
    generatedAt: new Date().toISOString(),
    clinic: (() => {
      const clinic = state.clinics.find((item) => item.id === clinicId);
      return clinic ? { id: clinic.id, name: clinic.name, region: clinic.region } : { id: clinicId };
    })(),
    patients: [] as ReturnType<typeof compactPatient>[],
    appointments: [] as ReturnType<typeof compactAppointment>[],
    staff: [] as ReturnType<typeof compactStaff>[],
    schedules: [] as Array<Record<string, unknown>>,
    services: [] as ReturnType<typeof compactService>[],
    cashRegisters: [] as ReturnType<typeof compactCashRegister>[],
    payments: [] as ReturnType<typeof compactPayment>[],
    expenses: [] as ReturnType<typeof compactExpense>[],
    invoices: [] as ReturnType<typeof compactInvoice>[],
    reports: [] as ReturnType<typeof compactReportSummary>[],
    events: [] as Array<Record<string, unknown>>
  };

  if (intent === "agenda") {
    selected.appointments = byClinic(state.appointments).slice(0, 40).map(compactAppointment);
    selected.staff = byClinic(state.staff).slice(0, 25).map(compactStaff);
    selected.schedules = byClinic(state.schedules).slice(0, 50).map((schedule) => ({
      doctorId: schedule.doctorId,
      specialty: schedule.specialty,
      day: schedule.day,
      startsAt: schedule.startsAt,
      endsAt: schedule.endsAt,
      verifiedHours: schedule.verifiedHours,
      appointments: schedule.appointments,
      status: schedule.status
    }));
    selected.services = byClinic(state.serviceCatalog).slice(0, 25).map(compactService);
  } else if (intent === "correos") {
    selected.appointments = byClinic(state.appointments)
      .filter((appointment) => appointment.reminderStatus === "pendiente" || matchedPatients.some((patient) => patient.id === appointment.patientId))
      .slice(0, 25)
      .map(compactAppointment);
    selected.patients = clinicallyRelevantPatients.slice(0, 6).map(compactPatient);
  } else if (intent === "contabilidad") {
    selected.appointments = byClinic(state.appointments).slice(0, 60).map(compactAppointment);
    selected.staff = byClinic(state.staff).filter((member) => member.role === "medico").slice(0, 25).map(compactStaff);
    selected.cashRegisters = byClinic(state.cashRegisters).slice(0, 24).map(compactCashRegister);
    selected.payments = byClinic(state.cashTransactions).slice(0, 100).map(compactPayment);
    selected.expenses = byClinic(state.cashExpenses).slice(0, 100).map(compactExpense);
    selected.invoices = byClinic(state.pendingInvoices).slice(0, 100).map(compactInvoice);
  } else if (intent === "historial") {
    selected.patients = clinicallyRelevantPatients.slice(0, 5).map(compactPatient);
    const patientIds = new Set(selected.patients.map((patient) => patient.id));
    selected.appointments = byClinic(state.appointments)
      .filter((appointment) => patientIds.has(appointment.patientId))
      .slice(0, 20)
      .map(compactAppointment);
    selected.staff = byClinic(state.staff).filter((member) => member.role === "medico").slice(0, 20).map(compactStaff);
  } else if (intent === "gestion-local") {
    selected.staff = byClinic(state.staff).slice(0, 40).map(compactStaff);
    selected.schedules = byClinic(state.schedules).slice(0, 60).map((schedule) => ({
      doctorId: schedule.doctorId,
      specialty: schedule.specialty,
      day: schedule.day,
      startsAt: schedule.startsAt,
      endsAt: schedule.endsAt,
      verifiedHours: schedule.verifiedHours,
      appointments: schedule.appointments,
      status: schedule.status
    }));
    selected.services = byClinic(state.serviceCatalog).slice(0, 30).map(compactService);
    selected.events = byClinic(state.events).slice(0, 25).map((event) => ({ type: event.type, at: event.at }));
  } else {
    selected.cashRegisters = byClinic(state.cashRegisters).slice(0, 24).map(compactCashRegister);
    selected.events = byClinic(state.events).slice(0, 25).map((event) => ({ type: event.type, at: event.at }));
    selected.reports = byClinic(state.reports).slice(0, 20).map(compactReportSummary);
  }

  const replacements: [string, string][] = [];
  rawPatients.forEach((patient, index) => {
    const alias = `Paciente ${String(index + 1).padStart(2, "0")}`;
    const entries: [string | undefined, string][] = [
      [patient.name, alias],
      [patient.id, alias],
      [patient.documentId, "documento omitido"],
      [patient.email, "correo omitido"],
      [patient.phone, "telefono omitido"],
      [patient.whatsapp, "contacto omitido"]
    ];
    entries.forEach(([value, replacement]) => {
      if (value) replacements.push([value, replacement]);
    });
  });
  byClinic(state.staff).forEach((member, index) => {
    const alias = `Personal ${String(index + 1).padStart(2, "0")}`;
    [member.name, member.id, member.email, member.phone, member.licenseNumber, member.signatureLabel].forEach((value) => {
      if (value) replacements.push([value, alias]);
    });
  });
  byClinic(state.appointments).forEach((appointment, index) => replacements.push([
    appointment.id,
    `Cita ${String(index + 1).padStart(2, "0")}`
  ]));
  byClinic(state.serviceCatalog).forEach((service, index) => replacements.push([
    service.id,
    `Servicio ${String(index + 1).padStart(2, "0")}`
  ]));
  replacements.sort((left, right) => right[0].length - left[0].length);

  function redact(value: unknown, key = ""): unknown {
    if (["documentId", "email", "phone", "whatsapp", "address"].includes(key)) return "dato omitido";
    if (typeof value === "string") {
      return replacements
        .reduce((text, [source, replacement]) => {
          const escaped = source.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
          const matcher = new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, "giu");
          return text.replace(matcher, replacement);
        }, value)
        .replace(/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/g, "correo omitido")
        .replace(/(?:https?:\/\/|gs:\/\/)[^\s,;]+/gi, "archivo omitido")
        .replace(/(?:\+?506[\s-]?)?(?:[2-8]\d{3})[\s-]?\d{4}/g, "telefono omitido")
        .replace(/\b\d-?\d{4}-?\d{4}\b/g, "identificacion omitida");
    }
    if (Array.isArray(value)) return value.map((item) => redact(item));
    if (value && typeof value === "object") {
      return Object.fromEntries(Object.entries(value).map(([childKey, childValue]) => [childKey, redact(childValue, childKey)]));
    }
    return value;
  }

  return { context: redact(selected) as Record<string, unknown>, prompt: redact(prompt) as string };
}

function getAstraFailure(error: unknown) {
  if (error instanceof AstraApiError) return { status: error.status, message: error.message };
  if (error instanceof Error && (error.name === "TimeoutError" || /timeout|aborted/i.test(error.message))) {
    return { status: 504, message: "Astra tardo demasiado en responder. Vuelve a intentarlo." };
  }
  return { status: 502, message: "No se pudo completar la tarea con Astra. Revisa la configuracion de OpenAI en Vercel." };
}

export async function GET(request: Request) {
  const auth = await requireAuthenticatedUser(request);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  return NextResponse.json({
    provider: "openai",
    assistant: "Astra",
    model: process.env.OPENAI_MODEL || "gpt-6.2-astra",
    configured: Boolean(process.env.OPENAI_API_KEY)
  });
}

export async function POST(request: Request) {
  const auth = await requireAuthenticatedUser(request);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const parsed = taskSchema.safeParse(await request.json());

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Payload invalido", issues: parsed.error.flatten() },
      { status: 400 }
    );
  }

  if (!canAccessClinic(auth.user, parsed.data.clinicId)) {
    return NextResponse.json({ error: "No tienes acceso a esta clinica." }, { status: 403 });
  }

  await hydrateState();
  const { context, prompt } = buildAstraExecutionContext(parsed.data.clinicId, parsed.data.intent, parsed.data.prompt);
  const task = createTask({ ...parsed.data, prompt });
  try {
    const modelResult = await runAstraTask({
      clinicId: task.clinicId,
      intent: task.intent,
      priority: task.priority,
      prompt,
      context
    });
    const result = {
      ...modelResult,
      taskId: task.id,
      clinicId: task.clinicId,
      intent: task.intent,
      priority: task.priority,
      playbook: `${task.intent}.astra`,
      dataSource: "vercel-openai",
      completedAt: new Date().toISOString(),
      modelRun: { ok: true, finalText: modelResult.outputText, meta: { model: modelResult.model } }
    };
    const updatedTask = patchTask(task.id, { status: "completed", result }) ?? task;
    addEvent({
      clinicId: task.clinicId,
      type: "astra.task.completed",
      message: `Astra completo una tarea de ${task.intent}.`
    });
    await persistState();
    return NextResponse.json({
      task: updatedTask,
      provider: "openai",
      model: modelResult.model,
      result
    });
  } catch (error) {
    const failure = getAstraFailure(error);
    const result = { ok: false, provider: "openai", error: failure.message };
    const updatedTask = patchTask(task.id, { status: "failed", result }) ?? task;
    addEvent({
      clinicId: task.clinicId,
      type: "astra.task.failed",
      message: `Astra no pudo completar una tarea de ${task.intent}.`
    });
    await persistState();

    return NextResponse.json({
      task: updatedTask,
      provider: "openai",
      error: failure.message,
      result
    }, { status: failure.status });
  }
}
