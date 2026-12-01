export type AstraTaskIntent =
  | "agenda"
  | "correos"
  | "contabilidad"
  | "historial"
  | "operaciones";

export type AstraTaskInput = {
  clinicId: string;
  intent: AstraTaskIntent;
  priority: "normal" | "alta" | "critica";
  prompt: string;
  context: Record<string, unknown>;
};

export class AstraApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "AstraApiError";
    this.status = status;
  }
}

function getOutputText(payload: Record<string, unknown>) {
  if (typeof payload.output_text === "string") return payload.output_text;
  if (!Array.isArray(payload.output)) return "";

  return payload.output
    .flatMap((item) => {
      if (!item || typeof item !== "object") return [];
      const content = (item as Record<string, unknown>).content;
      return Array.isArray(content) ? content : [];
    })
    .flatMap((item) => {
      if (!item || typeof item !== "object") return [];
      const block = item as Record<string, unknown>;
      return block.type === "output_text" && typeof block.text === "string" ? [block.text] : [];
    })
    .join("\n")
    .trim();
}

function normalizeList(value: unknown, fallback: string[]) {
  if (Array.isArray(value)) return value.filter((item): item is string => typeof item === "string").slice(0, 20);
  if (typeof value === "string" && value.trim()) return [value.trim()];
  return fallback;
}

function normalizeResult(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new AstraApiError(502, "Astra devolvio una respuesta sin el formato esperado.");
  }

  const result = value as Record<string, unknown>;
  const summary = typeof result.summary === "string" ? result.summary.trim() : "";
  if (!summary) throw new AstraApiError(502, "Astra no devolvio un resumen para la tarea.");

  return {
    summary,
    actions: normalizeList(result.actions, []),
    approvals: normalizeList(result.approvals, []),
    data:
      result.data && typeof result.data === "object" && !Array.isArray(result.data)
        ? result.data
        : {},
    next_step: typeof result.next_step === "string" ? result.next_step : "Revisar el resultado desde OpenClinic."
  };
}

export async function runAstraTask(input: AstraTaskInput) {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new AstraApiError(503, "Falta configurar OPENAI_API_KEY en las variables de entorno de Vercel.");
  }

  const model = process.env.OPENAI_MODEL || "gpt-6.2-astra";
  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {
      authorization: `Bearer ${apiKey}`,
      "content-type": "application/json"
    },
    body: JSON.stringify({
      model,
      reasoning: { effort: "low" },
      store: false,
      max_output_tokens: 1800,
      text: { format: { type: "json_object" } },
      instructions: [
        "Eres Astra, el asistente operativo de OpenClinic.",
        "Responde en espanol y devuelve un objeto JSON con summary, actions, approvals, data y next_step.",
        "Usa solo los datos entregados. No inventes datos clinicos, financieros, horarios ni aprobaciones.",
        "Nunca diagnostiques, prescribas, apruebes, firmes, envies correos o WhatsApp ni ejecutes pagos.",
        "Todo contenido medico queda como borrador y requiere aprobacion humana del medico.",
        "Para contabilidad usa CRC. Marca incertidumbres y datos faltantes como acciones pendientes de revision humana."
      ].join(" "),
      input: [
        "Responde exclusivamente en JSON válido con las claves summary, actions, approvals, data y next_step.",
        "Datos de la tarea:",
        JSON.stringify({
          clinicId: input.clinicId,
          intent: input.intent,
          priority: input.priority,
          instruction: input.prompt,
          context: input.context
        })
      ].join("\n\n")
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(50_000)
  });

  const payload = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok) {
    if (response.status === 401 || response.status === 403) {
      throw new AstraApiError(502, "OpenAI rechazo la llave configurada en Vercel. Revisa OPENAI_API_KEY.");
    }
    if (response.status === 429) {
      throw new AstraApiError(503, "OpenAI alcanzo un limite de uso o la cuenta necesita saldo.");
    }
    const error = payload.error && typeof payload.error === "object" ? (payload.error as Record<string, unknown>) : {};
    const message = typeof error.message === "string" ? error.message : `OpenAI respondio HTTP ${response.status}.`;
    throw new AstraApiError(response.status >= 500 ? 502 : response.status, message);
  }

  if (payload.status === "incomplete") {
    throw new AstraApiError(502, "Astra no termino la respuesta. Reduce el contexto o vuelve a ejecutar.");
  }

  const outputText = getOutputText(payload);
  if (!outputText) throw new AstraApiError(502, "Astra devolvio una respuesta vacia.");

  let parsed: unknown;
  try {
    parsed = JSON.parse(outputText);
  } catch {
    throw new AstraApiError(502, "Astra no devolvio un JSON valido para la tarea.");
  }

  return {
    ...normalizeResult(parsed),
    provider: "openai",
    model,
    responseId: typeof payload.id === "string" ? payload.id : undefined,
    usage: payload.usage ?? null,
    outputText
  };
}
