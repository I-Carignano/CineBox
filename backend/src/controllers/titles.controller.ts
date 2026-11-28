// Controller de títulos = capa HTTP: lee req, llama al service, traduce el resultado a status + JSON.
// Sin try/catch: Express 5 manda los errores de los handlers async al errorHandler central (500 genérico).
import { Request, Response } from "express";
import { isValidObjectId } from "mongoose";
import * as titlesService from "../services/titles.service.js";
import { sendError } from "../lib/http-errors.js";
import { isAdmin } from "../lib/roles.js";
import {
  CreateTitleInput,
  DeleteTitleQuery,
  ListTitlesInput,
  TitleType,
  UpdateTitleInput,
} from "../schemas/title.schema.js";
import { ITitleDocument } from "../models/Title.js";

// GET /api/titulos?page=1&search=...: la query ya viene validada en res.locals.query.
// ?estado=inactivas|todas solo lo respeta el service si quien pide es admin (req.user lo carga optionalAuth).
export async function listTitles(req: Request, res: Response): Promise<void> {
  res.status(200).json(await titlesService.listTitles(res.locals.query as ListTitlesInput, isAdmin(req.user)));
}

// Busca el título por id y responde 400 (id mal formado) o 404 (no existe) si corresponde.
// includeInactive: si es false, un título dado de baja también da 404 (lo público no lo ve).
// Devuelve null cuando ya respondió el error.
async function findOrReply(id: string, res: Response, includeInactive: boolean): Promise<ITitleDocument | null> {
  if (!isValidObjectId(id)) {
    sendError(res, 400, "El id no es válido");
    return null;
  }

  const title = await titlesService.findTitleById(id, includeInactive);
  if (!title) {
    sendError(res, 404, "Título no encontrado");
    return null;
  }

  return title;
}

// 400 si el (type, tmdbId) ya lo tiene otro título (índice único). Devuelve true si respondió el error.
async function replyIfTmdbIdTaken(
  type: TitleType,
  tmdbId: number | null | undefined,
  res: Response,
  exceptId?: string
): Promise<boolean> {
  if (tmdbId === null || tmdbId === undefined) return false;
  if (!(await titlesService.tmdbIdTaken(type, tmdbId, exceptId))) return false;
  sendError(res, 400, "Ya existe un título con ese id de TMDB", { tmdbId: ["Ese id de TMDB ya está cargado"] });
  return true;
}

// El admin ve también el detalle de uno dado de baja; el público y el user reciben 404.
export async function getTitleById(req: Request<{ id: string }>, res: Response): Promise<void> {
  const title = await findOrReply(req.params.id, res, isAdmin(req.user));
  if (title) res.status(200).json(title);
}

export async function createTitle(req: Request<{}, {}, CreateTitleInput>, res: Response): Promise<void> {
  if (await replyIfTmdbIdTaken(req.body.type, req.body.tmdbId, res)) return;
  // authMiddleware ya garantiza req.user; createdBy (quién lo cargó) lo pone el server, nunca viene en el body.
  const title = await titlesService.createTitle(req.body, req.user!.id);
  res.status(201).json(title);
}

// Las rutas de escritura son solo de admin (requireRole): buscan incluyendo los inactivos (includeInactive = true).
export async function replaceTitle(req: Request<{ id: string }, {}, CreateTitleInput>, res: Response): Promise<void> {
  const title = await findOrReply(req.params.id, res, true);
  if (!title) return;
  if (await replyIfTmdbIdTaken(req.body.type, req.body.tmdbId, res, req.params.id)) return;

  res.status(200).json(await titlesService.replaceTitle(title, req.body));
}

// PATCH parcial (incluye destacar / quitar destacado con { featured }). El tipo puede no venir en el body:
// se combina con el guardado para validar temporadas y el tmdbId único.
export async function updateTitle(req: Request<{ id: string }, {}, UpdateTitleInput>, res: Response): Promise<void> {
  const title = await findOrReply(req.params.id, res, true);
  if (!title) return;

  const type = req.body.type ?? title.type;
  const seasons = req.body.seasons ?? title.seasons;
  if (type === "movie" && seasons.length > 0) {
    sendError(res, 400, "Los datos enviados no son válidos", {
      seasons: ["Las temporadas son solo para series"],
    });
    return;
  }
  const tmdbId = req.body.tmdbId === undefined ? title.tmdbId : req.body.tmdbId;
  if ((req.body.type !== undefined || req.body.tmdbId !== undefined) && (await replyIfTmdbIdTaken(type, tmdbId, res, req.params.id))) {
    return;
  }

  res.status(200).json(await titlesService.updateTitle(title, req.body));
}

// DELETE /api/titulos/:id → baja lógica (200 con el título; si ya estaba inactivo, igual 200).
// DELETE /api/titulos/:id?permanente=true → baja física (204), también sobre uno inactivo.
export async function deleteTitle(req: Request<{ id: string }>, res: Response): Promise<void> {
  const title = await findOrReply(req.params.id, res, true);
  if (!title) return;

  const { permanente } = res.locals.query as DeleteTitleQuery;
  if (permanente) {
    await titlesService.deleteTitle(title);
    res.status(204).send();
    return;
  }

  res.status(200).json(await titlesService.deactivateTitle(title));
}

// PATCH /api/titulos/:id/restaurar → deshace la baja lógica (200; si ya estaba activo, igual 200).
export async function restoreTitle(req: Request<{ id: string }>, res: Response): Promise<void> {
  const title = await findOrReply(req.params.id, res, true);
  if (!title) return;

  res.status(200).json(await titlesService.restoreTitle(title));
}
