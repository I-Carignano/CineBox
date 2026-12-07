// Controller de títulos = capa HTTP: lee req, llama al service, traduce el resultado a status + JSON.
// Sin try/catch: Express 5 manda los errores de los handlers async al errorHandler central (500 genérico).
import { Request, Response } from "express";
import { isValidObjectId } from "mongoose";
import * as titlesService from "../services/titles.service.js";
import { sendError } from "../lib/http-errors.js";
import { detectImageType, IMAGE_TYPE_MESSAGE } from "../lib/image.js";
import { r2Enabled } from "../lib/r2.js";
import { isAdmin } from "../lib/roles.js";
import {
  deleteTitleImageObject,
  ownTitleImageKey,
  processTitleImage,
  titleImageField,
  TitleImageKind,
  uploadTitleImage,
} from "../services/title-images.service.js";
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
  res
    .status(200)
    .json(await titlesService.listTitles(res.locals.query as ListTitlesInput, isAdmin(req.user)));
}

// GET /api/titulos/filtros: lo que hay para elegir en Descubrir (géneros por tipo, rango de años y plataformas).
export async function getTitleFilters(_req: Request, res: Response): Promise<void> {
  res.status(200).json(await titlesService.getFilterOptions());
}

// Busca el título por id y responde 400 (id mal formado) o 404 (no existe) si corresponde.
// includeInactive: si es false, un título dado de baja también da 404 (lo público no lo ve).
// Devuelve null cuando ya respondió el error.
async function findOrReply(
  id: string,
  res: Response,
  includeInactive: boolean,
): Promise<ITitleDocument | null> {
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
  exceptId?: string,
): Promise<boolean> {
  if (tmdbId === null || tmdbId === undefined) return false;
  if (!(await titlesService.tmdbIdTaken(type, tmdbId, exceptId))) return false;
  sendError(res, 400, "Ya existe un título con ese id externo", {
    tmdbId: ["Ese id ya está cargado"],
  });
  return true;
}

// El admin ve también el detalle de uno dado de baja; el público y el user reciben 404.
export async function getTitleById(req: Request<{ id: string }>, res: Response): Promise<void> {
  const title = await findOrReply(req.params.id, res, isAdmin(req.user));
  if (title) res.status(200).json(title);
}

export async function createTitle(
  req: Request<{}, {}, CreateTitleInput>,
  res: Response,
): Promise<void> {
  if (await replyIfTmdbIdTaken(req.body.type, req.body.tmdbId, res)) return;
  // authMiddleware ya garantiza req.user; createdBy (quién lo cargó) lo pone el server, nunca viene en el body.
  const title = await titlesService.createTitle(req.body, req.user!.id);
  res.status(201).json(title);
}

// Las rutas de escritura son solo de admin (requireRole): buscan incluyendo los inactivos (includeInactive = true).
export async function replaceTitle(
  req: Request<{ id: string }, {}, CreateTitleInput>,
  res: Response,
): Promise<void> {
  const title = await findOrReply(req.params.id, res, true);
  if (!title) return;
  if (await replyIfTmdbIdTaken(req.body.type, req.body.tmdbId, res, req.params.id)) return;

  res.status(200).json(await titlesService.replaceTitle(title, req.body));
}

// PATCH parcial (incluye destacar / quitar destacado con { featured }). El tipo puede no venir en el body:
// se combina con el guardado para validar temporadas y el tmdbId único.
export async function updateTitle(
  req: Request<{ id: string }, {}, UpdateTitleInput>,
  res: Response,
): Promise<void> {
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
  if (
    (req.body.type !== undefined || req.body.tmdbId !== undefined) &&
    (await replyIfTmdbIdTaken(type, tmdbId, res, req.params.id))
  ) {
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

// ---- Póster y backdrop de los títulos cargados a mano (F7, DF39): R2 + sharp, solo admin ----

// Borrar de R2 es "mejor esfuerzo": si falla, el título ya quedó bien en la base y el archivo viejo queda huérfano;
// se loguea y se limpia cuando se elimine el título (borra todo su prefijo).
async function deleteImageQuietly(key: string): Promise<void> {
  try {
    await deleteTitleImageObject(key);
  } catch (error) {
    console.error("[titulos] no se pudo borrar de R2 la imagen anterior:", error);
  }
}

// La imagen de un título de TMDB la maneja TMDB (la resincronización la pisa): no se cambia ni se quita. 409 = el
// título existe, pero su origen no permite la acción. Devuelve true si respondió el error.
function replyIfFromTmdb(title: ITitleDocument, res: Response): boolean {
  if (title.source !== "tmdb") return false;
  sendError(
    res,
    409,
    "Este título fue importado: su póster y su backdrop se actualizan solos y no se pueden cambiar",
  );
  return true;
}

// PUT /api/titulos/:id/poster|backdrop (multipart, campo "imagen"): requireR2 y uploadTitleImageFile ya validaron
// R2, tamaño y tipo declarado. Acá: título, tipo real por los primeros bytes, recorte y WEBP con sharp, subida a R2,
// URL nueva en el título y borrado de la anterior si era nuestra (una de TMDB u otro sitio no se toca).
const putTitleImage =
  (kind: TitleImageKind) =>
  async (req: Request<{ id: string }>, res: Response): Promise<void> => {
    const title = await findOrReply(req.params.id, res, true);
    if (!title) return;
    if (replyIfFromTmdb(title, res)) return;

    const file = req.file;
    if (!file) {
      sendError(res, 400, 'Falta la imagen: mandala en el campo "imagen" (multipart/form-data)');
      return;
    }
    if (!detectImageType(file.buffer)) {
      sendError(res, 400, IMAGE_TYPE_MESSAGE);
      return;
    }

    let webp: Buffer;
    try {
      webp = await processTitleImage(kind, file.buffer);
    } catch (error) {
      // Cabecera de imagen válida pero el contenido está roto (o es enorme en píxeles): error del archivo, no del server.
      console.warn(
        "[titulos] imagen que sharp no pudo procesar:",
        error instanceof Error ? error.message : error,
      );
      sendError(
        res,
        400,
        "No se pudo leer la imagen: está dañada o es demasiado grande. Probá con otra",
      );
      return;
    }

    const field = titleImageField(kind);
    const previousUrl = title[field];
    const id = String(title._id);
    const { key, url } = await uploadTitleImage(id, kind, webp);
    let updated: ITitleDocument;
    try {
      updated = await titlesService.setTitleImage(title, field, url);
    } catch (error) {
      // Si no se pudo guardar la URL, el archivo recién subido no lo usa nadie: se borra.
      await deleteImageQuietly(key);
      throw error;
    }

    const previousKey = ownTitleImageKey(id, previousUrl);
    if (previousKey && previousKey !== key) await deleteImageQuietly(previousKey);

    res.status(200).json(updated);
  };

// DELETE /api/titulos/:id/poster|backdrop: deja el campo sin valor (el front vuelve al placeholder) y, si la imagen
// era nuestra, la borra de R2. Sin imagen no hace nada (204 igual). Funciona aunque R2 no esté configurado: en ese
// caso solo se saca la URL (no se puede saber si era nuestra ni borrarla).
const removeTitleImage =
  (kind: TitleImageKind) =>
  async (req: Request<{ id: string }>, res: Response): Promise<void> => {
    const title = await findOrReply(req.params.id, res, true);
    if (!title) return;
    if (replyIfFromTmdb(title, res)) return;

    const field = titleImageField(kind);
    const previousUrl = title[field];
    if (!previousUrl) {
      res.status(204).send();
      return;
    }

    // Primero la base: así la URL nunca apunta a un archivo que ya no existe.
    await titlesService.clearTitleImage(title, field);
    const key = r2Enabled ? ownTitleImageKey(String(title._id), previousUrl) : null;
    if (key) await deleteImageQuietly(key);
    res.status(204).send();
  };

export const uploadTitlePoster = putTitleImage("poster");
export const uploadTitleBackdrop = putTitleImage("backdrop");
export const deleteTitlePoster = removeTitleImage("poster");
export const deleteTitleBackdrop = removeTitleImage("backdrop");
