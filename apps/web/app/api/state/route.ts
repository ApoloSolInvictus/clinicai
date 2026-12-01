import { NextResponse } from "next/server";
import { getStateForAccess, hydrateState } from "@/lib/data";
import { requireAuthenticatedUser } from "@/lib/firebase-admin";
import { getActivePatientLinks } from "@/lib/patient-portal";

export async function GET(request: Request) {
  const auth = await requireAuthenticatedUser(request);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  if (["unregistered", "clinic-pending", "clinic-rejected"].includes(auth.user.role)) {
    return NextResponse.json({ error: "Tu cuenta todavia no tiene acceso al espacio de trabajo." }, { status: 403 });
  }

  await hydrateState();
  if (auth.user.role === "patient") {
    const patientLinks = await getActivePatientLinks(auth.user.uid);
    return NextResponse.json(getStateForAccess({ ...auth.user, patientLinks }));
  }
  return NextResponse.json(getStateForAccess(auth.user));
}
