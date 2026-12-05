// Controller del Modo deslizar (F10, DF51 y DF53) = capa HTTP. La query ya viene validada en res.locals.query.
// Sin try/catch: Express 5 manda los errores de los handlers async al errorHandler central (500 genérico).
import { Request, Response } from "express";
import * as swipeService from "../services/swipe.service.js";
import type { SwipeQuery } from "../schemas/swipe.schema.js";

// El usuario sale SIEMPRE de la sesión (authMiddleware), nunca de la query.
export async function getDeck(req: Request, res: Response): Promise<void> {
  const { type, limit, exclude } = res.locals.query as SwipeQuery;
  res.status(200).json(await swipeService.getDeck(req.user!.id, type, limit, exclude));
}
