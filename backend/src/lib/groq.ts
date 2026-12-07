// Cliente de Groq (F8, DF43): su API compatible con OpenAI (chat/completions con tool calling), con el fetch nativo
// de Node 22. Se eligió fetch en vez de "groq-sdk" porque usamos un solo endpoint: sin dependencia nueva, y el pedido,
// el timeout y el manejo de errores quedan a la vista.
// GROQ_API_KEY, GROQ_MODEL y GROQ_FALLBACK_MODEL se leen al arrancar: sin la key el asistente responde 503 y el resto de
// la API anda igual. El modelo de respaldo (opcional, DF64) atiende el pedido cuando el principal da 429: cada modelo
// tiene su propio cupo de tokens por minuto y por día.
// La key nunca se loguea ni sale del backend; de los errores de Groq se loguea solo el status y el código.

const API_URL = "https://api.groq.com/openai/v1/chat/completions";
const DEFAULT_MODEL = "openai/gpt-oss-20b";
const REQUEST_TIMEOUT_MS = 20_000;
const MAX_COMPLETION_TOKENS = 1500;

const apiKey = process.env.GROQ_API_KEY?.trim();
const model = process.env.GROQ_MODEL?.trim() || DEFAULT_MODEL;
const configuredFallback = process.env.GROQ_FALLBACK_MODEL?.trim();
const fallbackModel =
  configuredFallback && configuredFallback !== model ? configuredFallback : undefined;
if (!apiKey) console.warn("[groq] desactivado: falta GROQ_API_KEY. El asistente responde 503.");

// true = hay key; el endpoint del asistente funciona.
export const groqEnabled = Boolean(apiKey);
// true = hay un modelo de respaldo para cuando el principal da 429.
export const groqFallbackEnabled = Boolean(apiKey && fallbackModel);

// Cuando el principal da 429 se lo saltea un rato (lo que dice el retry-after, hasta un tope) para no pedirle de
// nuevo lo que se sabe que va a rechazar. El respaldo atiende mientras tanto.
const PRIMARY_SKIP_MAX_S = 300;
let primaryLimitedUntil = 0;
export const primaryIsLimited = (): boolean => Date.now() < primaryLimitedUntil;
export const markPrimaryLimited = (seconds: number): void => {
  primaryLimitedUntil = Date.now() + Math.min(seconds, PRIMARY_SKIP_MAX_S) * 1000;
};
export const resetPrimaryLimit = (): void => {
  primaryLimitedUntil = 0;
};

// ---- Formas de la API (el subconjunto que usamos) ----

export interface ToolCall {
  id: string;
  type: "function";
  function: { name: string; arguments: string }; // arguments = JSON en texto, lo escribe el modelo
}

export type GroqMessage =
  | { role: "system" | "user"; content: string }
  | { role: "assistant"; content: string | null; tool_calls?: ToolCall[] }
  | { role: "tool"; tool_call_id: string; content: string };

export interface ToolDefinition {
  type: "function";
  function: { name: string; description: string; parameters: Record<string, unknown> };
}

export interface Completion {
  content: string | null;
  toolCalls: ToolCall[];
  model: string; // el que respondió (el principal o el de respaldo)
}

// ---- Errores: ya traen el status y el mensaje en español que se le devuelve al usuario ----

export class GroqError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly options: {
      toolUseFailed?: boolean;
      retryAfterSeconds?: number;
      rateLimited?: boolean;
      tooLarge?: boolean;
    } = {},
  ) {
    super(message);
    this.name = "GroqError";
  }
}

const UNAVAILABLE = "El servicio del asistente no está disponible. Probá de nuevo en un rato.";

function errorCode(body: unknown): string | undefined {
  if (typeof body !== "object" || body === null || !("error" in body)) return undefined;
  const { error } = body;
  if (typeof error !== "object" || error === null || !("code" in error)) return undefined;
  return typeof error.code === "string" ? error.code : undefined;
}

// De un límite de Groq ("... on tokens per minute (TPM): Limit 8000, Used 6500, Requested 3000. Please try again in
// 2.1s") se loguean solo los números y el tipo de límite: nada del texto completo (trae el id de la organización).
function limitDetail(body: unknown): string {
  if (typeof body !== "object" || body === null || !("error" in body)) return "";
  const { error } = body;
  const message =
    typeof error === "object" && error !== null && "message" in error ? String(error.message) : "";
  const retryIn = message.match(/try again in ([\dhms.]+)/)?.[1];
  const parts = [
    message.match(
      /on (tokens per minute|requests per minute|tokens per day|requests per day)/,
    )?.[1],
    ...(["Limit", "Used", "Requested"] as const).map((name) => {
      const value = message.match(new RegExp(`${name} (\\d+)`))?.[1];
      return value ? `${name.toLowerCase()}=${value}` : undefined;
    }),
    retryIn ? `reintentar en ${retryIn}` : undefined,
  ];
  return parts.filter(Boolean).join(", ");
}

async function toGroqError(
  response: Response,
  requestTokens: number,
  modelName: string,
): Promise<GroqError> {
  const body: unknown = await response.json().catch(() => null);
  const code = errorCode(body);
  const detail = limitDetail(body);
  console.error(
    `[groq] ${modelName} respondió ${response.status}${code ? ` (${code})` : ""}${detail ? ` · ${detail}` : ""} · pedido de ~${requestTokens} tokens` +
      ` · retry-after=${response.headers.get("retry-after") ?? "-"}` +
      ` · tokens restantes=${response.headers.get("x-ratelimit-remaining-tokens") ?? "-"}`,
  );

  if (response.status === 429) {
    const retryAfter = Number(response.headers.get("retry-after"));
    const retryAfterSeconds =
      Number.isFinite(retryAfter) && retryAfter > 0 ? Math.ceil(retryAfter) : undefined;
    // Un límite diario (retry-after de minutos u horas) no se arregla "en unos segundos".
    const message =
      retryAfterSeconds && retryAfterSeconds > 120
        ? "El asistente llegó a su límite de uso por ahora. Probá de nuevo más tarde."
        : "Hay muchas consultas en este momento. Probá de nuevo en unos segundos.";
    return new GroqError(503, message, { retryAfterSeconds, rateLimited: true });
  }
  if (response.status === 401 || response.status === 403) {
    return new GroqError(503, "El asistente no está disponible en este momento.");
  }
  // Pedido demasiado grande (413) o conversación que no entra en el contexto del modelo.
  if (
    response.status === 413 ||
    code === "context_length_exceeded" ||
    code === "request_too_large"
  ) {
    return new GroqError(400, "La conversación es demasiado larga. Empezá una nueva.", {
      tooLarge: true,
    });
  }
  // El modelo escribió mal la llamada a una herramienta: el agente puede volver a pedirla.
  if (response.status === 400 && code === "tool_use_failed") {
    return new GroqError(
      502,
      "El asistente no pudo armar la respuesta. Probá reformular la pregunta.",
      {
        toolUseFailed: true,
      },
    );
  }
  return new GroqError(502, UNAVAILABLE);
}

interface CompletionResponse {
  choices?: { message?: { content?: string | null; tool_calls?: ToolCall[] } }[];
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
    total_tokens?: number;
    prompt_tokens_details?: { cached_tokens?: number };
  };
}

// Cuántos tokens tiene un pedido, a ojo (~4 caracteres por token): sirve para el log cuando Groq lo rechaza y no
// devuelve el `usage`. Los pedidos que sí andan loguean el número real.
const estimateTokens = (messages: GroqMessage[], tools: ToolDefinition[] | undefined): number =>
  Math.round((JSON.stringify(messages).length + (tools ? JSON.stringify(tools).length : 0)) / 4);

// Una vuelta del modelo. Sin `tools` solo puede contestar con texto. `signal` corta el pedido completo del usuario;
// además, cada llamada tiene su propio timeout.
export async function createCompletion(
  messages: GroqMessage[],
  tools: ToolDefinition[] | undefined,
  signal: AbortSignal,
  useFallback = false,
): Promise<Completion> {
  if (!apiKey) throw new GroqError(503, "El asistente no está configurado en este momento.");
  const modelName = useFallback && fallbackModel ? fallbackModel : model;

  let response: Response;
  let data: CompletionResponse;
  try {
    response = await fetch(API_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      signal: AbortSignal.any([signal, AbortSignal.timeout(REQUEST_TIMEOUT_MS)]),
      body: JSON.stringify({
        model: modelName,
        messages,
        temperature: 0.2, // poca creatividad: elegir bien las herramientas y no inventar
        max_completion_tokens: MAX_COMPLETION_TOKENS,
        // Los gpt-oss razonan antes de contestar: poco esfuerzo (más rápido) y sin devolver el razonamiento.
        ...(modelName.startsWith("openai/gpt-oss")
          ? { reasoning_effort: "low", include_reasoning: false }
          : {}),
        ...(tools ? { tools, tool_choice: "auto" } : {}),
      }),
    });
    if (!response.ok) throw await toGroqError(response, estimateTokens(messages, tools), modelName);
    data = (await response.json()) as CompletionResponse;
    if (data.usage) {
      console.log(
        `[groq] ${modelName} · ${messages.length} mensajes · tokens: prompt=${data.usage.prompt_tokens} completion=${data.usage.completion_tokens} total=${data.usage.total_tokens} (en caché: ${data.usage.prompt_tokens_details?.cached_tokens ?? 0})`,
      );
    }
  } catch (error) {
    if (error instanceof GroqError) throw error;
    const name = error instanceof Error ? error.name : "";
    console.error(`[groq] ${modelName} no respondió: ${name || "error de red"}`);
    if (name === "TimeoutError" || name === "AbortError") {
      throw new GroqError(502, "El asistente tardó demasiado en responder. Probá de nuevo.");
    }
    throw new GroqError(502, UNAVAILABLE);
  }

  const message = data.choices?.[0]?.message;
  if (!message) throw new GroqError(502, UNAVAILABLE);
  return {
    content: message.content ?? null,
    toolCalls: message.tool_calls ?? [],
    model: modelName,
  };
}
