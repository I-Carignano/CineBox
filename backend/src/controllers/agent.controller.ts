// Controller del asistente (F8, DF43): solo HTTP. El usuario sale de la sesión; el loop está en agent/agent.ts.
// Los errores de Groq ya traen su status (400, 502 o 503) y su mensaje; cualquier otro va al manejador central (500).
import { Request, Response } from "express";
import { runAgent } from "../agent/agent.js";
import { GroqError } from "../lib/groq.js";
import { sendError } from "../lib/http-errors.js";
import { ChatInput } from "../schemas/agent.schema.js";

// POST /api/agente/chat → { reply, titles }
export async function chat(req: Request, res: Response): Promise<void> {
  const { messages } = req.body as ChatInput;
  try {
    res.json(await runAgent(messages, req.user!.id));
  } catch (error) {
    if (!(error instanceof GroqError)) throw error;
    if (error.options.retryAfterSeconds)
      res.setHeader("Retry-After", String(error.options.retryAfterSeconds));
    sendError(res, error.status, error.message);
  }
}
