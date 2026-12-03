// El loop del asistente (F8, DF43): modelo → pide herramientas → se ejecutan → vuelve al modelo, hasta que contesta
// con texto. Como máximo MAX_TOOL_ROUNDS vueltas de herramientas; después se le pide que conteste con lo que tiene.
// No sabe nada de HTTP y no guarda la conversación: el historial llega entero desde el front en cada pedido.
import { createCompletion, Completion, GroqError, GroqMessage, ToolDefinition } from "../lib/groq.js";
import { ChatInput, REPLY_MAX } from "../schemas/agent.schema.js";
import { mentionedTitles } from "./mentions.js";
import { buildSystemPrompt } from "./prompt.js";
import { runTool, TitleCard, toolDefinitions, ToolContext } from "./tools.js";

export const MAX_TOOL_ROUNDS = 5;
const MAX_CALLS_PER_ROUND = 4;
const TOTAL_TIMEOUT_MS = 45_000; // todo el pedido, con sus vueltas

const NO_ANSWER = "No pude armar una respuesta. Probá reformular la pregunta.";

export interface AgentReply {
  reply: string;
  titles: TitleCard[];
}

// El modelo a veces escribe mal una llamada a herramienta: se intenta una vez más.
async function complete(messages: GroqMessage[], tools: ToolDefinition[] | undefined, signal: AbortSignal): Promise<Completion> {
  try {
    return await createCompletion(messages, tools, signal);
  } catch (error) {
    if (!(error instanceof GroqError) || !error.options.toolUseFailed) throw error;
    return createCompletion(messages, tools, signal);
  }
}

// Texto simple para el front: sin negritas, con guiones y espacios comunes (el modelo a veces usa otros), y nunca
// más largo que lo que el schema acepta de vuelta como historial.
function cleanReply(content: string | null): string {
  const text = (content ?? "")
    .replace(/\*\*/g, "")
    .replace(/[\u2010-\u2015]/g, "-")
    .replace(/[\u00a0\u2007\u202f]/g, " ")
    .trim();
  if (!text) return NO_ANSWER;
  return text.length > REPLY_MAX ? `${text.slice(0, REPLY_MAX - 1)}…` : text;
}

export async function runAgent(history: ChatInput["messages"], userId: string): Promise<AgentReply> {
  const signal = AbortSignal.timeout(TOTAL_TIMEOUT_MS);
  const context: ToolContext = { userId, found: new Map() };
  const messages: GroqMessage[] = [{ role: "system", content: buildSystemPrompt() }, ...history];
  const used: string[] = [];

  const finish = (content: string | null): AgentReply => {
    // Para seguir lo que hizo, sin escribir en el log lo que preguntó el usuario.
    console.log(`[agente] herramientas: ${used.join(", ") || "ninguna"}`);
    const reply = cleanReply(content);
    return { reply, titles: mentionedTitles(reply, context.found.values()) };
  };

  for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
    const answer = await complete(messages, toolDefinitions, signal);
    if (answer.toolCalls.length === 0) return finish(answer.content);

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
  messages.push({ role: "system", content: "No podés usar más herramientas. Contestá ahora con lo que ya tenés." });
  try {
    return finish((await createCompletion(messages, undefined, signal)).content);
  } catch (error) {
    // Si igual intenta llamar a una herramienta, Groq corta: se contesta con el aviso.
    if (error instanceof GroqError && error.options.toolUseFailed) return finish(null);
    throw error;
  }
}
