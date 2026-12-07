// Reglas del chat del asistente del lado del front (F8, DF43 y DF44).
import type { ChatEntry, ChatMessage } from "../types/agent";
import { getErrorMessage, getErrorStatus } from "./api";

// Los mismos límites que backend/src/schemas/agent.schema.ts.
export const CHAT_MESSAGE_MAX = 2000;
export const CHAT_HISTORY_MAX = 20;

// Preguntas del chat vacío: al tocarlas se envían.
export const CHAT_SUGGESTIONS = [
  "Recomendame algo según lo que califiqué",
  "Buscá películas de crimen antes del 2000",
  "¿Qué tengo en mis listas?",
  "¿Qué series de ciencia ficción hay?",
];

// Lo que viaja: rol y texto (el backend rechaza otros campos) de los últimos 20 y, en las respuestas del asistente,
// los ids de las tarjetas que mostró (DF68): así el backend no vuelve a recomendar lo mismo. El último siempre es del
// usuario, porque solo se envía después de escribir o al reintentar una pregunta sin respuesta.
export const toRequestMessages = (entries: ChatEntry[]): ChatMessage[] =>
  entries.slice(-CHAT_HISTORY_MAX).map(({ role, content, titles }) => ({
    role,
    content,
    ...(role === "assistant" && titles && titles.length > 0
      ? { titleIds: titles.slice(0, 10).map((title) => title.id) }
      : {}),
  }));

export interface ChatFailure {
  message: string;
  retry: boolean; // tiene sentido mandar lo mismo otra vez
  login?: boolean; // venció la sesión
}

export const toChatFailure = (error: unknown): ChatFailure => {
  const status = getErrorStatus(error);
  if (status === 429)
    return { message: "Esperá un momento antes de volver a preguntar.", retry: true };
  if (status === 502 || status === 503 || status === 504) {
    // El backend explica cada caso ("Hay muchas consultas en este momento…", "El asistente tardó demasiado…"): se
    // muestra eso. Solo si no hay explicación (ej.: el 504 del proxy, que no trae JSON) va el mensaje genérico.
    const message = getErrorMessage(error);
    const hasExplanation =
      message !== "" && !message.startsWith("Request failed") && message !== "Error desconocido";
    return {
      message: hasExplanation
        ? message
        : "El asistente no está disponible ahora. Probá de nuevo en un rato.",
      retry: true,
    };
  }
  if (status === 401) return { message: "Tu sesión venció.", retry: false, login: true };
  // 400 (ej.: conversación demasiado larga) trae su explicación y repetirlo daría lo mismo.
  return { message: getErrorMessage(error), retry: status !== 400 };
};
