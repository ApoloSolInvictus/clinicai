import { NextResponse } from "next/server";
import { getAdminFirestore } from "@/lib/firebase-admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function radiologyFileCollectionName() {
  return process.env.OPENCLINIC_RADIOLOGY_FILE_COLLECTION || "openclinic-radiology-files";
}

type RouteContext = {
  params: Promise<{ fileId: string }>;
};

export async function GET(request: Request, context: RouteContext) {
  const { fileId } = await context.params;
  const token = new URL(request.url).searchParams.get("token") ?? "";
  if (!fileId || !token) {
    return NextResponse.json({ error: "Archivo no encontrado." }, { status: 404 });
  }

  const snapshot = await (await getAdminFirestore()).collection(radiologyFileCollectionName()).doc(fileId).get();
  const data = snapshot.data();
  if (!snapshot.exists || !data || data.token !== token || typeof data.dataBase64 !== "string") {
    return NextResponse.json({ error: "Archivo no encontrado." }, { status: 404 });
  }

  const contentType = typeof data.contentType === "string" ? data.contentType : "application/octet-stream";
  const name = typeof data.name === "string" ? data.name.replace(/["\r\n]/g, "") : "radiology-file";
  const buffer = Buffer.from(data.dataBase64, "base64");

  return new Response(buffer, {
    headers: {
      "Content-Type": contentType,
      "Content-Length": String(buffer.length),
      "Content-Disposition": `inline; filename="${name}"`,
      "Cache-Control": "public, max-age=300"
    }
  });
}
