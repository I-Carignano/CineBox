// Rutas de "¿Qué veo hoy?" (F10, DF54), montadas en /api/que-veo-hoy. Público con sesión opcional. Es un GET: las
// respuestas no se guardan.
import { Router } from "express";
import { getPick } from "../controllers/quiz.controller.js";
import { optionalAuth } from "../middlewares/auth.middleware.js";
import { validateQuery } from "../middlewares/validate.js";
import { quizQuerySchema } from "../schemas/quiz.schema.js";

const router = Router();

router.get("/", optionalAuth, validateQuery(quizQuerySchema), getPick);

export default router;
