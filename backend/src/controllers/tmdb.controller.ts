// Controller de TMDB = capa HTTP de la búsqueda, el alta bajo demanda y el import (F3, DF13/DF14).
// Errores de TMDB: 404 de un título → 404 al cliente; el resto (token inválido, timeout, 429 sin cupo) sigue
// al errorHandler como 500 genérico, con el detalle solo en console.error (sin el token).
import { Request, Response } from "express";
import * as tmdbService from "../services/tmdb.service.js";
import * as titlesService from "../services/titles.service.js";
import { TmdbError } from "../services/tmdb.client.js";
import { sendError, zodDetails } from "../lib/http-errors.js";
import { isAdmin } from "../lib/roles.js";
import { ImportTmdbInput, SearchTmdbQuery, tmdbTitleParamsSchema } from "../schemas/tmdb.schema.js";

// GET /api/tmdb/buscar?q=dark&type=all&page=1 (público). La query ya viene validada en res.locals.query.
export async function searchTmdb(_req: Request, res: Response): Promise<void> {
  res.status(200).json(await tmdbService.search(res.locals.query as SearchTmdbQuery));
}

// GET /api/titulos/tmdb/:type/:tmdbId (público): devuelve el título local o lo trae de TMDB y lo guarda.
// 201 si se creó recién, 200 si ya estaba. Uno dado de baja no se reactiva solo: 404 salvo para admin.
export async function getOrImportTmdbTitle(req: Request, res: Response): Promise<void> {
  const parsed = tmdbTitleParamsSchema.safeParse(req.params);
  if (!parsed.success) {
    sendError(res, 400, "Los datos enviados no son válidos", zodDetails(parsed.error));
    return;
  }
  const { type, tmdbId } = parsed.data;

  const existing = await titlesService.findTitleByTmdbId(type, tmdbId);
  if (existing) {
    if (existing.active || isAdmin(req.user)) res.status(200).json(existing);
    else sendError(res, 404, "Título no encontrado");
    return;
  }

  try {
    const { title, status } = await tmdbService.syncTitle(type, tmdbId, null);
    res.status(status === "created" ? 201 : 200).json(title);
  } catch (error) {
    if (error instanceof TmdbError && error.status === 404) {
      sendError(res, 404, "Ese título no existe en TMDB");
      return;
    }
    throw error;
  }
}

// POST /api/tmdb/importar { movies, series } (admin y superadmin): el mismo import del script, acotado.
export async function importFromTmdb(req: Request<{}, {}, ImportTmdbInput>, res: Response): Promise<void> {
  const summary = await tmdbService.importPopular({ movies: req.body.movies ?? 0, series: req.body.series ?? 0 });
  console.log(`[tmdb] import pedido por ${req.user!.id}: ${JSON.stringify(summary)}`);
  res.status(200).json(summary);
}
