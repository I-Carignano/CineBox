// Controller de "¿Qué veo hoy?" (F10, DF54) = capa HTTP. La query ya viene validada en res.locals.query.
// Sin try/catch: Express 5 manda los errores de los handlers async al errorHandler central (500 genérico).
import { Request, Response } from "express";
import type { QuizQuery } from "../schemas/quiz.schema.js";
import * as quizService from "../services/quiz.service.js";

// Con sesión (optionalAuth) el resultado es personalizado; el usuario sale SIEMPRE de la sesión, nunca de la query.
export async function getPick(req: Request, res: Response): Promise<void> {
  res.status(200).json(await quizService.pickTonight(req.user?.id, res.locals.query as QuizQuery));
}
