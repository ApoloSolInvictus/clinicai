export type RadiologyLanguage = "es" | "en";

export type RadiologyAnalysisResult = {
  ok: true;
  provider: "rapidapi-radiology";
  imageUrl: string;
  message: string;
  language: RadiologyLanguage;
  analysis: string;
  raw: unknown;
  receivedAt: string;
};

export type RadiologyImageFile = {
  name: string;
  contentType: string;
  buffer: Buffer;
};

const DEFAULT_HOST = "ai-radiology-reporting-x-ray-interpretation-api.p.rapidapi.com";
const DEFAULT_TIMEOUT_MS = 8_000;
const DEFAULT_ROUTE_BUDGET_MS = 8_000;

const responseTextKeys = [
  "report",
  "result",
  "analysis",
  "findings",
  "interpretation",
  "impression",
  "message",
  "text",
  "output",
  "answer",
  "description"
];

function getRapidApiKey() {
  return process.env.RADIOLOGY_RAPIDAPI_KEY ?? process.env.RAPIDAPI_KEY ?? process.env.X_RAPIDAPI_KEY ?? "";
}

function getRapidApiHost() {
  return process.env.RADIOLOGY_RAPIDAPI_HOST ?? process.env.RAPIDAPI_HOST ?? process.env.X_RAPIDAPI_HOST ?? DEFAULT_HOST;
}

function getTimeoutMs() {
  const configured = Number(process.env.RADIOLOGY_RAPIDAPI_TIMEOUT_MS ?? DEFAULT_TIMEOUT_MS);
  const requested = Number.isFinite(configured) && configured > 0 ? configured : DEFAULT_TIMEOUT_MS;
  const routeBudget = Number(process.env.RADIOLOGY_RAPIDAPI_ROUTE_BUDGET_MS ?? DEFAULT_ROUTE_BUDGET_MS);
  const budget = Number.isFinite(routeBudget) && routeBudget > 0 ? routeBudget : DEFAULT_ROUTE_BUDGET_MS;
  return Math.min(requested, budget);
}

function truncateText(value: string, maxLength = 12_000) {
  return value.length > maxLength ? `${value.slice(0, maxLength)}...` : value;
}

function compactPayload(value: unknown): unknown {
  if (typeof value === "string") return truncateText(value);
  if (!value || typeof value !== "object") return value;
  try {
    const serialized = JSON.stringify(value);
    if (serialized.length > 18_000) {
      return { truncated: true, preview: serialized.slice(0, 18_000) };
    }
    return JSON.parse(serialized) as unknown;
  } catch {
    return value;
  }
}

function collectResponseText(value: unknown, depth = 0): string[] {
  if (depth > 5 || value == null) return [];
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed ? [trimmed] : [];
  }
  if (typeof value === "number" || typeof value === "boolean") return [];
  if (Array.isArray(value)) {
    return value.flatMap((item) => collectResponseText(item, depth + 1));
  }
  if (typeof value !== "object") return [];

  const record = value as Record<string, unknown>;
  const preferred = responseTextKeys.flatMap((key) => collectResponseText(record[key], depth + 1));
  if (preferred.length > 0) return preferred;
  return Object.values(record).flatMap((item) => collectResponseText(item, depth + 1));
}

async function parseRapidApiPayload(response: Response) {
  const text = await response.text();
  if (!text.trim()) return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return text;
  }
}

export function getDefaultRadiologyMessage(language: RadiologyLanguage) {
  if (language === "en") {
    return "Check this X-ray for pneumonia, lung abnormalities, fractures or urgent radiological findings. Return findings, impression and limitations for physician review.";
  }

  return "Analiza esta radiografia para detectar signos de neumonia, anormalidades pulmonares, fracturas u otros hallazgos urgentes. Devuelve hallazgos, impresion y limitaciones para revision medica.";
}

export async function analyzeRadiologyImage(input: {
  imageUrl: string;
  message: string;
  language: RadiologyLanguage;
  imageFile?: RadiologyImageFile;
}): Promise<RadiologyAnalysisResult> {
  const key = getRapidApiKey();
  const host = getRapidApiHost();

  if (!key) {
    throw new Error("RapidAPI no esta configurado. Agrega RAPIDAPI_KEY o RADIOLOGY_RAPIDAPI_KEY en Vercel.");
  }
  if (!host) {
    throw new Error("RapidAPI Host no esta configurado. Agrega RAPIDAPI_HOST o RADIOLOGY_RAPIDAPI_HOST en Vercel.");
  }

  const url = new URL(`https://${host}/check`);
  url.searchParams.set("message", input.message || getDefaultRadiologyMessage(input.language));
  url.searchParams.set("language", input.language);
  url.searchParams.set("noqueue", "1");

  const headers: Record<string, string> = {
    accept: "application/json",
    "x-rapidapi-key": key,
    "x-rapidapi-host": host
  };
  let body: BodyInit;
  if (input.imageFile) {
    const formData = new FormData();
    formData.set(
      "image",
      new Blob([new Uint8Array(input.imageFile.buffer)], { type: input.imageFile.contentType || "application/octet-stream" }),
      input.imageFile.name || "radiology-image.jpg"
    );
    body = formData;
  } else {
    url.searchParams.set("imageUrl", input.imageUrl);
    headers["content-type"] = "application/x-www-form-urlencoded";
    body = new URLSearchParams({ image: "" });
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), getTimeoutMs());

  try {
    const response = await fetch(url, {
      method: "POST",
      headers,
      body,
      signal: controller.signal
    });

    const payload = await parseRapidApiPayload(response);
    if (!response.ok) {
      const detail = typeof payload === "string" ? payload : JSON.stringify(payload);
      throw new Error(`RapidAPI respondio HTTP ${response.status}: ${truncateText(detail ?? "", 500)}`);
    }

    const analysis = collectResponseText(payload).join("\n\n").trim();
    return {
      ok: true,
      provider: "rapidapi-radiology",
      imageUrl: input.imageUrl,
      message: input.message,
      language: input.language,
      analysis: analysis || "La API respondio correctamente, pero no devolvio texto interpretable.",
      raw: compactPayload(payload),
      receivedAt: new Date().toISOString()
    };
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw new Error("RapidAPI no respondio antes del tiempo limite configurado.");
    }
    if (error instanceof TypeError && error.message.toLowerCase().includes("fetch")) {
      throw new Error(
        "No se pudo conectar con RapidAPI. Revisa RAPIDAPI_HOST, RAPIDAPI_KEY y que la URL del archivo sea publica HTTPS; si es PDF, el proveedor podria requerir JPG."
      );
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}
