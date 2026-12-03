// Cliente de Groq (F8, DF43): su API compatible con OpenAI (chat/completions con tool calling), con el fetch nativo
// de Node 22. Se eligió fetch en vez de "groq-sdk" porque usamos un solo endpoint: sin dependencia nueva, y el pedido,
// el timeout y el manejo de errores quedan a la vista.
// GROQ_API_KEY y GROQ_MODEL se leen al arrancar: sin la key el asistente responde 503 y el resto de la API anda igual.
// La key nunca se loguea ni sale del backend; de los errores de Groq se loguea solo el status y el código.

const API_URL = "https://api.groq.com/openai/v1/chat/completions";
const DEFAULT_MODEL = "openai/gpt-oss-20b";
const REQUEST_TIMEOUT_MS = 20_000;
const MAX_COMPLETION_TOKENS = 1500;

const apiKey = process.env.GROQ_API_KEY?.trim();
const model = process.env.GROQ_MODEL?.trim() || DEFAULT_MODEL;
if (!apiKey) console.warn("[groq] desactivado: falta GROQ_API_KEY. El asistente responde 503.");

// true = hay key; el endpoint del asistente funciona.
export const groqEnabled = Boolean(apiKey);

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
}

// ---- Errores: ya traen el status y el mensaje en español que se le devuelve al usuario ----

export class GroqError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly options: { toolUseFailed?: boolean; retryAfterSeconds?: number } = {}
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

async function toGroqError(response: Response): Promise<GroqError> {
  const code = errorCode(await response.json().catch(() => null));
  console.error(`[groq] respondió ${response.status}${code ? ` (${code})` : ""}`);

  if (response.status === 429) {
    const retryAfter = Number(response.headers.get("retry-after"));
    return new GroqError(503, "El asistente está muy pedido en este momento. Esperá un minuto y probá de nuevo.", {
      retryAfterSeconds: Number.isFinite(retryAfter) && retryAfter > 0 ? Math.ceil(retryAfter) : undefined,
    });
  }
  if (response.status === 401 || response.status === 403) {
    return new GroqError(503, "El asistente no está disponible en este momento.");
  }
  if (response.status === 413) return new GroqError(400, "La conversación es demasiado larga. Empezá una nueva.");
  // El modelo escribió mal la llamada a una herramienta: el agente puede volver a pedirla.
  if (response.status === 400 && code === "tool_use_failed") {
    return new GroqError(502, "El asistente no pudo armar la respuesta. Probá reformular la pregunta.", {
      toolUseFailed: true,
    });
  }
  return new GroqError(502, UNAVAILABLE);
}

interface CompletionResponse {
  choices?: { message?: { content?: string | null; tool_calls?: ToolCall[] } }[];
}

// Una vuelta del modelo. Sin `tools` solo puede contestar con texto. `signal` corta el pedido completo del usuario;
// además, cada llamada tiene su propio timeout.
export async function createCompletion(
  messages: GroqMessage[],
  tools: ToolDefinition[] | undefined,
  signal: AbortSignal
): Promise<Completion> {
  if (!apiKey) throw new GroqError(503, "El asistente no está configurado en este momento.");

  let response: Response;
  let data: CompletionResponse;
  try {
    response = await fetch(API_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      signal: AbortSignal.any([signal, AbortSignal.timeout(REQUEST_TIMEOUT_MS)]),
      body: JSON.stringify({
        model,
        messages,
        temperature: 0.2, // poca creatividad: elegir bien las herramientas y no inventar
        max_completion_tokens: MAX_COMPLETION_TOKENS,
        // Los gpt-oss razonan antes de contestar: poco esfuerzo (más rápido) y sin devolver el razonamiento.
        ...(model.startsWith("openai/gpt-oss") ? { reasoning_effort: "low", include_reasoning: false } : {}),
        ...(tools ? { tools, tool_choice: "auto" } : {}),
      }),
    });
    if (!response.ok) throw await toGroqError(response);
    data = (await response.json()) as CompletionResponse;
  } catch (error) {
    if (error instanceof GroqError) throw error;
    const name = error instanceof Error ? error.name : "";
    console.error(`[groq] no respondió: ${name || "error de red"}`);
    if (name === "TimeoutError" || name === "AbortError") {
      throw new GroqError(502, "El asistente tardó demasiado en responder. Probá de nuevo.");
    }
    throw new GroqError(502, UNAVAILABLE);
  }

  const message = data.choices?.[0]?.message;
  if (!message) throw new GroqError(502, UNAVAILABLE);
  return { content: message.content ?? null, toolCalls: message.tool_calls ?? [] };
}
