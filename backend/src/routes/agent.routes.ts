// Rutas del asistente: /api/agente (F8, DF43). Sin lógica de negocio acá.
// Orden: sesión (401) → Groq configurado (503) → límite por usuario (429) → body (400).
import { Router, Request, Response, NextFunction } from "express";
import { chat } from "../controllers/agent.controller.js";
import { groqEnabled } from "../lib/groq.js";
import { sendError } from "../lib/http-errors.js";
import { authMiddleware } from "../middlewares/auth.middleware.js";
import { userRateLimit } from "../middlewares/rate-limit.js";
import { validateBody } from "../middlewares/validate.js";
import { chatSchema } from "../schemas/agent.schema.js";

const router = Router();

function requireAgent(_req: Request, res: Response, next: NextFunction): void {
  if (!groqEnabled) {
    sendError(res, 503, "El asistente no está configurado en este momento.");
    return;
  }
  next();
}

// Cada mensaje consume cuota de Groq: solo con sesión y con tope por usuario.
const chatLimit = userRateLimit({ max: 20, windowMs: 60_000 });

router.post("/chat", authMiddleware, requireAgent, chatLimit, validateBody(chatSchema), chat);

export default router;
