import { serveRadiologyFile } from "../../serve-radiology-file";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ fileId: string; filename: string }>;
};

export async function GET(request: Request, context: RouteContext) {
  const { fileId } = await context.params;
  return serveRadiologyFile(request, fileId);
}
