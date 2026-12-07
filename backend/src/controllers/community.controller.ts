// Controller de la Comunidad (DF72) = capa HTTP, solo lectura y pública (sin sesión). La query y los params ya vienen
// validados en res.locals. Sin try/catch: Express 5 manda los errores de los handlers async al errorHandler central.
import { Request, Response } from "express";
import { sendError } from "../lib/http-errors.js";
import type {
  CommunityCriticsQuery,
  CommunityListsQuery,
  CommunityReviewsQuery,
  CommunityUserParams,
} from "../schemas/community.schema.js";
import * as communityService from "../services/community.service.js";

export async function getReviews(_req: Request, res: Response): Promise<void> {
  const { page, limit, type } = res.locals.query as CommunityReviewsQuery;
  res.status(200).json(await communityService.listCommunityReviews({ page, limit, type }));
}

export async function getLists(_req: Request, res: Response): Promise<void> {
  const { page, limit } = res.locals.query as CommunityListsQuery;
  res.status(200).json(await communityService.listCommunityLists({ page, limit }));
}

export async function getCritics(_req: Request, res: Response): Promise<void> {
  const { limit } = res.locals.query as CommunityCriticsQuery;
  res.status(200).json({ data: await communityService.listCritics(limit) });
}

export async function getUser(_req: Request, res: Response): Promise<void> {
  const { id } = res.locals.params as CommunityUserParams;
  const profile = await communityService.getCommunityProfile(id);
  if (!profile) {
    // Mismo 404 si no existe, se eliminó o está dado de baja: no se avisa cuál de las tres.
    sendError(res, 404, "Usuario no encontrado");
    return;
  }
  res.status(200).json({ data: profile });
}

// GET /api/inicio/comunidad: el resumen de la home en un solo pedido.
export async function getHomeSummary(_req: Request, res: Response): Promise<void> {
  res.status(200).json(await communityService.getHomeCommunity());
}
