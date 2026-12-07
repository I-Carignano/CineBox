// Controller de calificaciones = capa HTTP: lee req, decide permisos (dueño / admin, DF09) y traduce el
// resultado del service a status + JSON. Sin try/catch: Express 5 manda los errores al errorHandler (500).
// Reglas:
//   - Leer: público. Una calificación oculta (baja lógica) o de un título dado de baja es 404, salvo para su
//     dueño y para el admin.
//   - Crear (POST): siempre a nombre de quien pide (el admin también: contenido editorial de CineBox). Si ya existe
//     la de ese título y temporada, 409.
//   - Escribir la propia: cualquier usuario logueado. Sobre una ajena: 403, salvo admin/superadmin.
//   - Borrar: el dueño la borra para siempre; el admin modera (DELETE = ocultar, ?permanente=true = borrar).
import { Request, Response } from "express";
import { isValidObjectId } from "mongoose";
import * as ratingsService from "../services/ratings.service.js";
import * as titlesService from "../services/titles.service.js";
import { sendError } from "../lib/http-errors.js";
import { isAdmin } from "../lib/roles.js";
import { IRatingDocument } from "../models/Rating.js";
import { ITitleDocument } from "../models/Title.js";
import {
  CreateRatingInput,
  DeleteRatingQuery,
  ListRatingsInput,
  MyRatingsInput,
  SummaryQuery,
  UpdateRatingInput,
  UpsertRatingInput,
} from "../schemas/rating.schema.js";

const isOwner = (req: Request, rating: IRatingDocument): boolean =>
  !!req.user && rating.userId === req.user.id;

// ---- Ayudas: cada una responde el error y devuelve null si algo no va ----

// Título por id: 400 si el id es inválido, 404 si no existe o está dado de baja (includeInactive = false).
async function findTitleOrReply(
  id: string,
  res: Response,
  includeInactive: boolean,
): Promise<ITitleDocument | null> {
  if (!isValidObjectId(id)) {
    sendError(res, 400, "El id del título no es válido");
    return null;
  }
  const title = await titlesService.findTitleById(id, includeInactive);
  if (!title) {
    sendError(res, 404, "Título no encontrado");
    return null;
  }
  return title;
}

// La temporada tiene que ser de una serie y existir en ella. null = el título completo (siempre vale).
function seasonIsValidOrReply(
  title: ITitleDocument,
  season: number | null | undefined,
  res: Response,
): boolean {
  if (season === null || season === undefined) return true;
  if (title.type !== "series") {
    sendError(res, 400, "Los datos enviados no son válidos", {
      season: ["Las temporadas son solo para series"],
    });
    return false;
  }
  if (!title.seasons.some((item) => item.number === season)) {
    sendError(res, 400, "Los datos enviados no son válidos", {
      season: [`La serie no tiene temporada ${season}`],
    });
    return false;
  }
  return true;
}

// Calificación por id que quien pide puede VER: 400 id inválido; 404 si no existe o si está oculta (o es de
// un título dado de baja) y quien pide no es el dueño ni admin.
async function findVisibleOrReply(
  req: Request<{ id: string }>,
  res: Response,
): Promise<IRatingDocument | null> {
  if (!isValidObjectId(req.params.id)) {
    sendError(res, 400, "El id no es válido");
    return null;
  }
  const rating = await ratingsService.findRatingById(req.params.id);
  const privileged = !!rating && (isOwner(req, rating) || isAdmin(req.user));
  if (
    !rating ||
    (!privileged && (!rating.active || !(await ratingsService.isTitleActive(rating.titleId))))
  ) {
    sendError(res, 404, "Calificación no encontrada");
    return null;
  }
  return rating;
}

// Para escribir: además de verla, tiene que ser suya o ser admin (403 para otro user).
async function findWritableOrReply(
  req: Request<{ id: string }>,
  res: Response,
): Promise<IRatingDocument | null> {
  const rating = await findVisibleOrReply(req, res);
  if (!rating) return null;
  if (!isOwner(req, rating) && !isAdmin(req.user)) {
    sendError(res, 403, "No tenés permisos para modificar una calificación de otro usuario");
    return null;
  }
  return rating;
}

// watchedAt solo tiene sentido si la vio: mandar fecha junto con watched: false es un error, no se ignora.
function watchedAtIsValidOrReply(input: UpdateRatingInput, res: Response): boolean {
  if (input.watched === false && input.watchedAt) {
    sendError(res, 400, "Los datos enviados no son válidos", {
      watchedAt: ["Solo se puede poner la fecha si la marcás como vista"],
    });
    return false;
  }
  return true;
}

// 409 al mover una calificación a un título y temporada donde el dueño ya tiene otra. Para el admin que edita la de
// otro usuario, el mensaje habla del usuario y no de "vos".
function sendRatingConflict(
  res: Response,
  ownerIsMe: boolean,
  season: number | null,
  existingId: string | null,
): void {
  const where = `de ese título${season !== null ? ` para la temporada ${season}` : ""}`;
  const who = ownerIsMe
    ? `Ya tenés una calificación ${where}`
    : `Ese usuario ya tiene una calificación ${where}`;
  sendError(
    res,
    409,
    `${who}${existingId ? ` (id ${existingId})` : ""}. Editá esa o eliminala antes de mover esta`,
  );
}

// ---- Handlers ----

// GET /api/calificaciones: reseñas públicas. ?estado= solo lo respeta el service si quien pide es admin.
export async function listReviews(req: Request, res: Response): Promise<void> {
  res
    .status(200)
    .json(
      await ratingsService.listReviews(res.locals.query as ListRatingsInput, isAdmin(req.user)),
    );
}

// GET /api/calificaciones/mias (authMiddleware garantiza req.user).
export async function listMyRatings(req: Request, res: Response): Promise<void> {
  res
    .status(200)
    .json(await ratingsService.listMyRatings(req.user!.id, res.locals.query as MyRatingsInput));
}

// GET /api/calificaciones/titulo/:titleId/resumen?season=N: promedio y conteos de la comunidad.
// Con sesión suma `mia` (la calificación propia para ese título y temporada, o null). Sin sesión, mia = null.
export async function getTitleSummary(
  req: Request<{ titleId: string }>,
  res: Response,
): Promise<void> {
  const title = await findTitleOrReply(req.params.titleId, res, isAdmin(req.user));
  if (!title) return;
  const season = (res.locals.query as SummaryQuery).season ?? null;
  if (!seasonIsValidOrReply(title, season, res)) return;

  const [summary, own] = await Promise.all([
    ratingsService.getSummary(String(title._id), season),
    req.user
      ? ratingsService.findOwnRating(req.user.id, String(title._id), season)
      : Promise.resolve(null),
  ]);
  res.status(200).json({ ...summary, mia: own });
}

// PUT /api/calificaciones/titulo/:titleId: crea (201) o actualiza (200) la calificación propia.
export async function upsertRating(
  req: Request<{ titleId: string }, {}, UpsertRatingInput>,
  res: Response,
): Promise<void> {
  // Solo se califica lo que está en el catálogo: un título dado de baja da 404 también para el admin.
  const title = await findTitleOrReply(req.params.titleId, res, false);
  if (!title) return;
  if (!seasonIsValidOrReply(title, req.body.season, res)) return;
  if (!watchedAtIsValidOrReply(req.body, res)) return;

  const { rating, created } = await ratingsService.upsertRating(req.user!.id, title, req.body);
  res.status(created ? 201 : 200).json(await ratingsService.toView(rating));
}

// POST /api/calificaciones (DF59): crea la calificación propia (userId sale de la sesión, nunca del body).
// 201 si la creó; 409 si ya tenía una para ese título y temporada (no la pisa: para cambiarla, PUT o PATCH).
export async function createRating(
  req: Request<{}, {}, CreateRatingInput>,
  res: Response,
): Promise<void> {
  // Solo se califica lo que está en el catálogo: un título dado de baja da 404 también para el admin.
  const title = await findTitleOrReply(req.body.titleId, res, false);
  if (!title) return;
  if (!seasonIsValidOrReply(title, req.body.season, res)) return;
  if (!watchedAtIsValidOrReply(req.body, res)) return;

  const { rating, created } = await ratingsService.createRating(req.user!.id, title, req.body);
  if (!created) {
    sendError(
      res,
      409,
      `Ya tenés una calificación de este título${req.body.season != null ? ` para la temporada ${req.body.season}` : ""} (id ${rating._id}). ` +
        "Para cambiarla usá PUT /api/calificaciones/titulo/:titleId o PATCH /api/calificaciones/:id",
    );
    return;
  }
  res.status(201).json(await ratingsService.toView(rating));
}

// GET /api/calificaciones/:id
export async function getRatingById(req: Request<{ id: string }>, res: Response): Promise<void> {
  const rating = await findVisibleOrReply(req, res);
  if (rating) res.status(200).json(await ratingsService.toView(rating));
}

// PATCH /api/calificaciones/:id: el dueño o un admin. Puede cambiar los datos y también mover la calificación a otro
// título o temporada (DF61): 404 si el título no existe o está de baja, 400 si la temporada no corresponde, 409 si ya hay otra.
export async function updateRating(
  req: Request<{ id: string }, {}, UpdateRatingInput>,
  res: Response,
): Promise<void> {
  const rating = await findWritableOrReply(req, res);
  if (!rating) return;
  if (!watchedAtIsValidOrReply(req.body, res)) return;

  // DF61: si cambia el título o la temporada, el destino tiene que existir, ser coherente y estar libre.
  const target = ratingsService.resolveTarget(rating, req.body);
  const moves =
    target.titleId !== String(rating.titleId) || target.season !== (rating.season ?? null);
  if (moves) {
    // Solo se mueve a lo que está en el catálogo: un título dado de baja da 404 también para el admin.
    const title = await findTitleOrReply(target.titleId, res, false);
    if (!title) return;
    if (!seasonIsValidOrReply(title, target.season, res)) return;
    const other = await ratingsService.findOtherRatingOfOwner(
      rating,
      target.titleId,
      target.season,
    );
    if (other) {
      sendRatingConflict(res, isOwner(req, rating), target.season, String(other._id));
      return;
    }
  }

  const saved = await ratingsService.updateRating(rating, req.body);
  if (!saved) {
    sendRatingConflict(res, isOwner(req, rating), target.season, null);
    return;
  }
  res.status(200).json(await ratingsService.toView(saved));
}

// DELETE /api/calificaciones/:id
//   - Dueño: la borra para siempre (204), sea o no admin.
//   - Admin sobre una ajena: baja lógica = ocultarla (200); con ?permanente=true, baja física (204).
export async function deleteRating(req: Request<{ id: string }>, res: Response): Promise<void> {
  const rating = await findWritableOrReply(req, res);
  if (!rating) return;

  const { permanente } = res.locals.query as DeleteRatingQuery;
  if (isOwner(req, rating) || permanente) {
    await ratingsService.deleteRating(rating);
    res.status(204).send();
    return;
  }
  res.status(200).json(await ratingsService.toView(await ratingsService.deactivateRating(rating)));
}

// PATCH /api/calificaciones/:id/restaurar (solo admin): vuelve a mostrar una calificación oculta.
export async function restoreRating(req: Request<{ id: string }>, res: Response): Promise<void> {
  const rating = await findVisibleOrReply(req, res);
  if (!rating) return;
  res.status(200).json(await ratingsService.toView(await ratingsService.restoreRating(rating)));
}
