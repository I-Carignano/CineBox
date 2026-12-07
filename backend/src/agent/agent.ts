// El loop del asistente (F8, DF43): modelo → pide herramientas → se ejecutan → vuelve al modelo, hasta que contesta
// con texto. Como máximo MAX_TOOL_ROUNDS vueltas de herramientas; después se le pide que conteste con lo que tiene.
// No sabe nada de HTTP y no guarda la conversación: el historial llega desde el front en cada pedido (texto de
// usuario y asistente, y de este último los ids de las tarjetas que mostró, DF68) y acá se recorta, porque Groq limita
// los tokens por minuto y cada vuelta reenvía todo. El texto del modelo es siempre lo que se muestra: si llega vacío, con
// la lista primero o recomendando algo ya mostrado o nombrado por el usuario, se reintenta una vez pidiendo que redacte,
// y lo que igual quede repetido se saca (DF68: en una charla ningún título recomendado se repite ni es uno nombrado).
import {
  createCompletion,
  Completion,
  GroqError,
  GroqMessage,
  groqFallbackEnabled,
  markPrimaryLimited,
  primaryIsLimited,
  ToolDefinition,
} from "../lib/groq.js";
import { foldName } from "../lib/names.js";
import { ChatInput, REPLY_MAX } from "../schemas/agent.schema.js";
import { findTitlesByNames } from "../services/titles.service.js";
import { mentionedTitles, namedByUser } from "./mentions.js";
import { buildSystemPrompt } from "./prompt.js";
import { runTool, TitleCard, toolDefinitions, ToolContext } from "./tools.js";

export const MAX_TOOL_ROUNDS = 5;
const MAX_CALLS_PER_ROUND = 4;
const TOTAL_TIMEOUT_MS = 45_000; // todo el pedido, con sus vueltas

// Historial que se manda al modelo (DF63): los últimos HISTORY_MESSAGES mensajes, las respuestas viejas del asistente
// acortadas y un tope de caracteres en total. Si Groq igual dice que es muy grande, se reintenta con solo la última
// pregunta y los resultados de herramientas acortados.
export const HISTORY_MESSAGES = 6;
export const OLD_REPLY_CHARS = 600;
export const HISTORY_CHARS = 4000;
const TOOL_RESULT_CHARS_ON_SHRINK = 1500;
// Un 429 de Groq (tokens por minuto) se espera UNA vez si el retry-after es corto y entra en el tiempo que queda.
const MAX_RATE_LIMIT_WAIT_S = 25;
const MARGIN_AFTER_WAIT_MS = 10_000;

const NO_ANSWER = "No pude armar una respuesta. Probá reformular la pregunta.";
const EMPTY_REPLY_RETRY =
  "Tu respuesta llegó vacía. Escribí ahora la respuesta para el usuario con lo que ya tenés: una frase de entrada y, por cada título, una línea con el motivo.";
const LIST_FIRST_RETRY =
  "Tu respuesta arranca con la lista: primero va una frase que conteste lo que dijo el usuario (y en qué te basaste), después los títulos y al final una frase de cierre.";
const blockedRetry = (names: string[]) =>
  `Sacá de la lista ${names.join(", ")}: el usuario ya los nombró o ya se los recomendaste. No los menciones como recomendación.`;

export interface AgentReply {
  reply: string;
  titles: TitleCard[];
}

type History = ChatInput["messages"];

// Recorta el historial: lo último, con las respuestas viejas del asistente acortadas y sin pasarse de HISTORY_CHARS
// (se descarta lo más viejo; el último mensaje, la pregunta, siempre queda).
export function trimHistory(history: History): History {
  const recent = history.slice(-HISTORY_MESSAGES);
  const last = recent.length - 1;
  const trimmed = recent.map((message, index) =>
    index < last && message.role === "assistant" && message.content.length > OLD_REPLY_CHARS
      ? { ...message, content: `${message.content.slice(0, OLD_REPLY_CHARS)}…` }
      : message,
  );
  let total = trimmed.reduce((sum, message) => sum + message.content.length, 0);
  while (trimmed.length > 1 && total > HISTORY_CHARS) total -= trimmed.shift()!.content.length;
  // Si lo más viejo que quedó es del asistente, la charla arranca en una respuesta sin pregunta: se la saca.
  while (trimmed.length > 1 && trimmed[0].role === "assistant") trimmed.shift();
  return trimmed;
}

// Deja solo la última pregunta (más lo que se hizo en este pedido) y acorta los resultados de herramientas.
function shrinkMessages(messages: GroqMessage[]): void {
  const lastUser = messages.map((message) => message.role).lastIndexOf("user");
  if (lastUser > 1) messages.splice(1, lastUser - 1);
  messages.forEach((message, index) => {
    if (message.role === "tool" && message.content.length > TOOL_RESULT_CHARS_ON_SHRINK) {
      messages[index] = {
        ...message,
        content: message.content.slice(0, TOOL_RESULT_CHARS_ON_SHRINK),
      };
    }
  });
}

const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener("abort", () => (clearTimeout(timer), reject(signal.reason)), {
      once: true,
    });
  });

// ¿La respuesta arranca con un título en lista ("- ", "• ", "1. ") sin una frase antes?
const startsWithList = (text: string): boolean => /^(?:[-*•]|\d+[.)])\s/.test(text);

// Las líneas de lista ("- Título (año): motivo") y el título de cada una.
const listLines = (text: string): string[] =>
  text.split("\n").filter((line) => /^\s*-\s/.test(line));
function titleOfLine(line: string): string {
  const body = line.replace(/^\s*-\s+/, "");
  const cut = body.includes(" (") ? body.indexOf(" (") : body.indexOf(": ");
  return (cut > 0 ? body.slice(0, cut) : body).trim();
}

// Texto simple para el front: sin markdown (DF68: "*Prisoners*" salía con los asteriscos), con guiones y espacios comunes (el modelo a veces usa otros), y nunca
// más largo que lo que el schema acepta de vuelta como historial.
function cleanReply(content: string | null): string {
  const text = (content ?? "")
    .replace(/^(\s*)\*\s/gm, "$1- ") // viñetas "* " → "- "
    .replace(/\*/g, "") // negritas y cursivas: el front muestra el texto tal cual, sin markdown
    .replace(/[\u2010-\u2015]/g, "-")
    .replace(/[\u00a0\u2007\u202f]/g, " ")
    .trim();
  if (!text) return NO_ANSWER;
  return text.length > REPLY_MAX ? `${text.slice(0, REPLY_MAX - 1)}…` : text;
}

export async function runAgent(history: History, userId: string): Promise<AgentReply> {
  const startedAt = Date.now();
  const signal = AbortSignal.timeout(TOTAL_TIMEOUT_MS);
  // Lo que ya mostró en esta charla (de TODO el historial, no solo de lo recortado): las herramientas no lo vuelven a ofrecer.
  const alreadyRecommended = [...new Set(history.flatMap((message) => message.titleIds ?? []))];
  // Y lo que el usuario nombró en cualquiera de sus mensajes: tampoco se le recomienda.
  const named = namedByUser(history.filter((m) => m.role === "user").map((m) => m.content));
  const context: ToolContext = {
    userId,
    found: new Map(),
    alreadyRecommended,
    named,
    recommending: false,
    lookedUp: false,
  };
  const messages: GroqMessage[] = [
    { role: "system", content: buildSystemPrompt() },
    // A Groq solo viajan rol y texto: los ids de las tarjetas son de acá.
    ...trimHistory(history).map(({ role, content }) => ({ role, content })),
  ];
  const used: string[] = [];
  // Con modelo de respaldo, si el principal está limitado se arranca directo con el respaldo.
  let useFallback = groqFallbackEnabled && primaryIsLimited();
  let answeredBy = "";
  let waits = 0; // cuántas veces esperó un 429 en este pedido (solo sin modelo de respaldo)
  let shrunk = false; // ya acortó el historial en este pedido

  // Una vuelta del modelo, con los reintentos que corresponden (una vez cada uno): el modelo escribió mal una llamada a
  // herramienta; Groq limitó los tokens (429: pasa al modelo de respaldo si hay uno; si no, se espera el retry-after
  // si es corto y entra en el tiempo que queda); o el pedido es demasiado grande (se acorta el historial).
  const complete = async (tools: ToolDefinition[] | undefined): Promise<Completion> => {
    let toolRetried = false;
    for (;;) {
      try {
        const completion = await createCompletion(messages, tools, signal, useFallback);
        answeredBy = completion.model;
        return completion;
      } catch (error) {
        if (!(error instanceof GroqError)) throw error;
        const { toolUseFailed, rateLimited, tooLarge, retryAfterSeconds } = error.options;
        if (toolUseFailed && !toolRetried) {
          toolRetried = true;
          continue;
        }
        if (tooLarge && !shrunk) {
          shrunk = true;
          console.warn("[agente] pedido demasiado grande: se reintenta con el historial más corto");
          shrinkMessages(messages);
          continue;
        }
        if (rateLimited && groqFallbackEnabled) {
          // Con respaldo no se espera el retry-after: el mismo pedido va, una vez, al otro modelo (cupo aparte). Si el
          // respaldo también da 429, se corta con el mensaje claro.
          if (useFallback) throw error;
          markPrimaryLimited(retryAfterSeconds ?? 10);
          useFallback = true;
          console.warn(
            "[agente] el modelo principal dio 429: el pedido sigue con el modelo de respaldo",
          );
          continue;
        }
        if (rateLimited) {
          const waitSeconds = retryAfterSeconds ?? 3;
          const left = TOTAL_TIMEOUT_MS - (Date.now() - startedAt);
          // Un reintento; solo si el segundo retry-after es de un instante (el límite se corrió apenas) se espera otra vez.
          const allowed =
            waits === 0 ? waitSeconds <= MAX_RATE_LIMIT_WAIT_S : waits === 1 && waitSeconds <= 2;
          if (allowed && waitSeconds * 1000 + MARGIN_AFTER_WAIT_MS < left) {
            waits++;
            console.warn(
              `[agente] límite de Groq: se espera ${waitSeconds} s y se reintenta una vez`,
            );
            await sleep(waitSeconds * 1000 + 250, signal);
            continue;
          }
        }
        throw error;
      }
    }
  };

  // La regla de no repetir ni recomendar lo nombrado vale siempre, salvo que el pedido haya sido consultar un título
  // puntual o los datos del usuario (y no recomendó nada).
  const guarded = () => context.recommending || !context.lookedUp;

  // Las líneas de lista de la respuesta que recomiendan un título ya mostrado o nombrado por el usuario (salvo que el pedido
  // solo haya consultado un título puntual o datos del usuario: `guarded`). Cada línea se resuelve por nombre y tiene que coincidir exacto: "Alien" no es "Alien: Covenant".
  const blockedLines = async (text: string): Promise<{ line: string; name: string }[]> => {
    if (!guarded()) return [];
    const lines = listLines(text);
    const resolved = await findTitlesByNames(lines.map(titleOfLine));
    return lines.flatMap((line, index) => {
      const title = resolved[index];
      const name = titleOfLine(line);
      const exact =
        title &&
        [title.title, title.originalTitle, ...(title.alternativeTitles ?? [])].some(
          (candidate) => candidate && foldName(candidate) === foldName(name),
        );
      const blocked = exact && (alreadyRecommended.includes(String(title._id)) || named(title));
      return blocked ? [{ line, name }] : [];
    });
  };

  const finish = async (content: string | null): Promise<AgentReply> => {
    // Para seguir lo que hizo, sin escribir en el log lo que preguntó el usuario.
    console.log(
      `[agente] herramientas: ${used.join(", ") || "ninguna"} · ya mostrados: ${alreadyRecommended.length} · modelo: ${answeredBy || "-"}`,
    );
    let reply = cleanReply(content);
    if (!guarded()) return { reply, titles: mentionedTitles(reply, context.found.values()) };
    // Red de seguridad (DF68): lo que igual haya quedado repetido o nombrado se saca del texto y de las tarjetas.
    const dropped = new Set((await blockedLines(reply)).map(({ line }) => line));
    if (dropped.size > 0) {
      console.warn(
        `[agente] se sacaron ${dropped.size} títulos repetidos o nombrados de la respuesta`,
      );
      reply = reply
        .split("\n")
        .filter((line) => !dropped.has(line))
        .join("\n");
    }
    const allowed = [...context.found.values()].filter(({ blocked }) => !blocked);
    return { reply, titles: mentionedTitles(reply, allowed) };
  };

  // Contesta con el texto del modelo. UN reintento sin herramientas pidiéndole que redacte si llegó vacío, si arranca con
  // la lista sin una frase antes o si recomienda algo ya mostrado o nombrado por el usuario (DF68); si el reintento
  // tampoco sirve queda lo que había, sin lo repetido (o el aviso genérico si era vacío).
  const answerWith = async (content: string | null): Promise<AgentReply> => {
    const first = content?.trim() ?? "";
    const blocked = first ? await blockedLines(cleanReply(first)) : [];
    const problems = [
      ...(!first ? ["vacío"] : []),
      ...(startsWithList(first) ? ["con la lista primero"] : []),
      ...(blocked.length > 0 ? ["con títulos ya mostrados o nombrados"] : []),
    ];
    if (problems.length === 0) return finish(content);
    console.warn(`[agente] el modelo contestó ${problems.join(" y ")}: se reintenta una vez`);
    if (first) messages.push({ role: "assistant", content: first });
    messages.push({
      role: "system",
      content: !first
        ? EMPTY_REPLY_RETRY
        : [
            startsWithList(first) ? LIST_FIRST_RETRY : "",
            blocked.length > 0 ? blockedRetry(blocked.map(({ name }) => name)) : "",
            "Reescribí la respuesta.",
          ]
            .filter(Boolean)
            .join(" "),
    });
    try {
      const retry = (await complete(undefined)).content;
      return finish(retry?.trim() ? retry : content);
    } catch (error) {
      // Si igual intenta llamar a una herramienta, Groq corta: se contesta con lo que había.
      if (error instanceof GroqError && error.options.toolUseFailed) return finish(content);
      throw error;
    }
  };

  for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
    const answer = await complete(toolDefinitions);
    if (answer.toolCalls.length === 0) return answerWith(answer.content);

    messages.push({ role: "assistant", content: answer.content, tool_calls: answer.toolCalls });
    for (const [index, call] of answer.toolCalls.entries()) {
      // Cada llamada pedida necesita su respuesta, aunque no se ejecute.
      const skipped = index >= MAX_CALLS_PER_ROUND;
      if (!skipped) used.push(call.function.name);
      messages.push({
        role: "tool",
        tool_call_id: call.id,
        content: skipped
          ? JSON.stringify({ error: "Demasiadas herramientas juntas: pedí menos" })
          : await runTool(call.function.name, call.function.arguments, context),
      });
    }
  }

  // Llegó al tope: una última vuelta SIN herramientas.
  messages.push({
    role: "system",
    content: "No podés usar más herramientas. Contestá ahora con lo que ya tenés.",
  });
  try {
    return await answerWith((await complete(undefined)).content);
  } catch (error) {
    // Si igual intenta llamar a una herramienta, Groq corta: se contesta con el aviso.
    if (error instanceof GroqError && error.options.toolUseFailed) return finish(null);
    throw error;
  }
}
