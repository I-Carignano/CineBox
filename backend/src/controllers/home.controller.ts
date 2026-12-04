// Controller de la home (F9, DF45 a DF47) = capa HTTP. La query ya viene validada en res.locals.query.
// Sin try/catch: Express 5 manda los errores de los handlers async al errorHandler central (500 genérico).
import { Request, Response } from "express";
import * as homeService from "../services/home.service.js";
import type { HomeSectionQuery, ReleasesQuery, TmdbTrendingQuery } from "../schemas/home.schema.js";

export async function getReleases(_req: Request, res: Response): Promise<void> {
  const { type, limit } = res.locals.query as ReleasesQuery;
  res.status(200).json(await homeService.getReleases(type, limit));
}

export async function getTmdbTrending(_req: Request, res: Response): Promise<void> {
  const { window, type, limit } = res.locals.query as TmdbTrendingQuery;
  res.status(200).json(await homeService.getTmdbTrending(window, type, limit));
}

// El usuario sale SIEMPRE de la sesión (authMiddleware), nunca de la query.
export async function getRecommended(req: Request, res: Response): Promise<void> {
  const { type, limit } = res.locals.query as HomeSectionQuery;
  res.status(200).json(await homeService.getRecommended(req.user!.id, type, limit));
}

export async function getTrending(_req: Request, res: Response): Promise<void> {
  const { type, limit } = res.locals.query as HomeSectionQuery;
  res.status(200).json(await homeService.getTrending(type, limit));
}

export async function getPopular(_req: Request, res: Response): Promise<void> {
  const { type, limit } = res.locals.query as HomeSectionQuery;
  res.status(200).json(await homeService.getPopular(type, limit));
}
