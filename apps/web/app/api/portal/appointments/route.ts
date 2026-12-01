import { NextResponse } from "next/server";
import { z } from "zod";
import { getState, getStateForAccess, hydrateState, persistState, upsertAppointment } from "@/lib/data";
import { isFirebaseAdminConfigured, requireAuthenticatedUser } from "@/lib/firebase-admin";
import { getActivePatientLinks } from "@/lib/patient-portal";

const bookingSchema = z.object({
  clinicId: z.string().min(1),
  serviceId: z.string().min(1),
  doctorId: z.string().min(1),
  startsAt: z.string().datetime({ local: true })
});

const weekdayNames = ["domingo", "lunes", "martes", "miercoles", "jueves", "viernes", "sabado"];

function timeInMinutes(value: string) {
  const [hours, minutes] = value.split(":").map(Number);
  return Number.isFinite(hours) && Number.isFinite(minutes) ? hours * 60 + minutes : -1;
}

function costaRicaCurrentWallTime() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Costa_Rica",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23"
  }).formatToParts(new Date());
  const value = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${value.year}-${value.month}-${value.day}T${value.hour}:${value.minute}`;
}

function dateTimeAtMinute(date: string, minute: number) {
  const [year, month, day] = date.split("-").map(Number);
  const value = new Date(Date.UTC(year, month - 1, day, 0, minute));
  return `${value.toISOString().slice(0, 10)}T${String(value.getUTCHours()).padStart(2, "0")}:${String(value.getUTCMinutes()).padStart(2, "0")}`;
}

export async function POST(request: Request) {
  if (!isFirebaseAdminConfigured()) return NextResponse.json({ error: "Firestore Admin no esta configurado." }, { status: 503 });
  const auth = await requireAuthenticatedUser(request);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  if (auth.user.role !== "patient" || !auth.user.email) {
    return NextResponse.json({ error: "Solo una cuenta de paciente puede solicitar una cita." }, { status: 403 });
  }

  const parsed = bookingSchema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: "Datos de cita invalidos." }, { status: 400 });
  const links = await getActivePatientLinks(auth.user.uid);
  if (!links.some((link) => link.clinicId === parsed.data.clinicId)) {
    return NextResponse.json({ error: "Primero acepta la invitacion de esta clinica." }, { status: 403 });
  }

  await hydrateState();
  const clinicState = getState();
  const link = links.find((item) => item.clinicId === parsed.data.clinicId)!;
  const patient = clinicState.patients.find((item) => item.id === link.patientId && item.clinicId === link.clinicId);
  const service = clinicState.serviceCatalog.find((item) => item.id === parsed.data.serviceId && item.clinicId === link.clinicId);
  const doctor = clinicState.staff.find((item) => item.id === parsed.data.doctorId && item.clinicId === link.clinicId && item.role === "medico" && item.status === "activo");
  if (!patient || !service || !doctor) return NextResponse.json({ error: "Paciente, servicio o medico no disponible." }, { status: 404 });
  if (doctor.serviceIds.length > 0 && !doctor.serviceIds.includes(service.id)) {
    return NextResponse.json({ error: "El medico no ofrece este servicio." }, { status: 400 });
  }

  const startsAt = parsed.data.startsAt.slice(0, 16);
  const [date, time] = startsAt.split("T");
  const [year, month, dayOfMonth] = date.split("-").map(Number);
  const startMinute = timeInMinutes(time);
  if (!date || !time || ![year, month, dayOfMonth].every(Number.isFinite) || startMinute < 0 || startsAt <= costaRicaCurrentWallTime()) {
    return NextResponse.json({ error: "Selecciona una fecha y hora futura." }, { status: 400 });
  }

  const day = weekdayNames[new Date(Date.UTC(year, month - 1, dayOfMonth)).getUTCDay()];
  const endMinute = startMinute + service.durationMinutes;
  const schedule = clinicState.schedules.find((item) =>
    item.clinicId === link.clinicId &&
    item.doctorId === doctor.id &&
    item.status === "verificado" &&
    item.day.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase() === day &&
    startMinute >= timeInMinutes(item.startsAt) &&
    endMinute <= timeInMinutes(item.endsAt)
  );
  if (!schedule) return NextResponse.json({ error: "El horario elegido no coincide con un espacio medico verificado." }, { status: 400 });

  const endsAt = dateTimeAtMinute(date, endMinute);
  const conflict = clinicState.appointments.some((appointment) => {
    if (appointment.clinicId !== link.clinicId || appointment.doctorId !== doctor.id || appointment.status === "cancelada") return false;
    const existingStart = appointment.startsAt.replace(" ", "T").slice(0, 16);
    const existingEnd = appointment.endsAt.replace(" ", "T").slice(0, 16);
    return startsAt < existingEnd && endsAt > existingStart;
  });
  if (conflict) return NextResponse.json({ error: "Ese espacio acaba de ocuparse. Selecciona otra hora." }, { status: 409 });

  const channels = [
    ...(patient.communication.email && patient.email ? ["email" as const] : []),
    ...(patient.communication.whatsapp && patient.whatsapp ? ["whatsapp" as const] : [])
  ];
  const { appointment } = upsertAppointment({
    clinicId: link.clinicId,
    patientId: patient.id,
    patientName: patient.name,
    doctorId: doctor.id,
    doctorName: doctor.name,
    serviceId: service.id,
    serviceName: service.name,
    startsAt,
    endsAt,
    serviceSubtotal: service.price,
    ivaRate: service.ivaRate,
    ivaAmount: Math.round(service.price * service.ivaRate / 100),
    price: Math.round(service.price * (1 + service.ivaRate / 100)),
    currency: service.currency,
    doctorHonorarium: service.doctorHonorarium,
    status: "solicitada",
    paymentStatus: "pendiente",
    reminderChannels: channels,
    reminderStatus: "pendiente",
    reportDeliveryStatus: service.requiresReportApproval ? "aprobacion-medica" : "pendiente",
    createdBy: `Portal paciente: ${auth.user.uid}`,
    notes: "Solicitud creada desde el portal del paciente; pendiente de confirmacion de la clinica."
  });
  await persistState();

  const patientLinks = await getActivePatientLinks(auth.user.uid);
  return NextResponse.json({ appointment, state: getStateForAccess({ ...auth.user, patientLinks }) }, { status: 201 });
}
