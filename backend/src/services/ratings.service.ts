// Capa de servicio de calificaciones: lógica de negocio y acceso a datos. No sabe nada de HTTP.
// Los ids llegan validados por el controller; los permisos (dueño / admin) también los decide el controller.
// Lo público solo ve calificaciones activas de títulos activos: si el admin da de baja un título, sus
// reseñas dejan de verse sin tocarlas (y vuelven si se restaura).
import { PipelineStage, QueryFilter, Types } from "mongoose";
import Rating, { IRating, IRatingDocument } from "../models/Rating.js";
import Title, { ITitleDocument } from "../models/Title.js";
import {
  CreateRatingInput,
  ListRatingsInput,
  MyRatingsInput,
  RatingStatus,
  SCORE_MAX,
  SCORE_MIN,
  UpdateRatingInput,
  UpsertRatingInput,
} from "../schemas/rating.schema.js";
import type { TitleType } from "../schemas/title.schema.js";
import type { TitleLean } from "./titles.service.js"; // solo el tipo: titles.service ya importa este archivo
import { Paginated } from "../types/pagination.types.js";
import { emptyUser, findPublicUsers, PublicUser } from "../lib/public-users.js";

// ---- Forma de salida: la calificación con datos públicos del autor y del título ----

export type RatingAuthor = PublicUser;

export interface RatingTitle {
  _id: Types.ObjectId;
  title: string;
  posterUrl: string | null;
  type: string;
}

export type RatingView = IRating & {
  _id: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
  author: RatingAuthor;
  title: RatingTitle | null;
};

type RatingPlain = IRating & { _id: Types.ObjectId; createdAt: Date; updatedAt: Date };

// Agrega autor y título a cada calificación con UNA consulta a "user" y UNA a "titles", sin importar cuántas
// haya en la página. Solo datos públicos: nunca el email ni el rol.
async function toViews(ratings: RatingPlain[]): Promise<RatingView[]> {
  const titleIds = [...new Set(ratings.map((rating) => String(rating.titleId)))];

  const [userById, titles] = await Promise.all([
    findPublicUsers(ratings.map((rating) => rating.userId)),
    Title.find({ _id: { $in: titleIds } }, { title: 1, posterUrl: 1, type: 1 }).lean(),
  ]);
  const titleById = new Map(titles.map((title) => [String(title._id), title]));

  return ratings.map((rating) => {
    const title = titleById.get(String(rating.titleId));
    return {
      ...rating,
      // Si el usuario se eliminó, la calificación queda con autor vacío (el front muestra "Usuario eliminado").
      author: userById.get(rating.userId) ?? emptyUser(rating.userId),
      title: title
        ? {
            _id: title._id,
            title: title.title,
            posterUrl: title.posterUrl ?? null,
            type: title.type,
          }
        : null,
    };
  });
}

export async function toView(rating: IRatingDocument): Promise<RatingView> {
  const [view] = await toViews([rating.toObject() as RatingPlain]);
  return view;
}

// ---- Listados ----

const ACTIVE_ONLY: QueryFilter<IRatingDocument> = { active: { $ne: false } };

function statusFilter(status: RatingStatus): QueryFilter<IRatingDocument> {
  if (status === "inactivas") return { active: false };
  if (status === "todas") return {};
  return { ...ACTIVE_ONLY };
}

// Pagina con una aggregation: $lookup al título solo para filtrar los de títulos dados de baja (cuando hace
// falta) y $facet para traer la página y el total en una sola consulta.
async function paginate(
  filter: QueryFilter<IRatingDocument>,
  { page, limit }: { page: number; limit: number },
  sort: Record<string, 1 | -1>,
  onlyActiveTitles: boolean,
  titleType?: string,
): Promise<Paginated<RatingView>> {
  const pipeline: PipelineStage[] = [{ $match: filter }];
  if (onlyActiveTitles) {
    pipeline.push(
      {
        $lookup: {
          from: Title.collection.name,
          localField: "titleId",
          foreignField: "_id",
          as: "titleState",
          pipeline: [{ $project: { active: 1, type: 1 } }],
        },
      },
      {
        $match: {
          "titleState.active": { $ne: false },
          "titleState.0": { $exists: true },
          // Película o serie (solo /mias lo usa): se compara con el título de la calificación.
          ...(titleType ? { "titleState.type": titleType } : {}),
        },
      },
      { $project: { titleState: 0 } },
    );
  }
  pipeline.push(
    // _id como desempate: si no, dos calificaciones del mismo momento podrían repetirse entre páginas.
    { $sort: { ...sort, _id: 1 } },
    {
      $facet: {
        data: [{ $skip: (page - 1) * limit }, { $limit: limit }],
        total: [{ $count: "count" }],
      },
    },
  );

  const [result] = await Rating.aggregate<{ data: RatingPlain[]; total: { count: number }[] }>(
    pipeline,
  );
  const total = result?.total[0]?.count ?? 0;
  return {
    data: await toViews(result?.data ?? []),
    meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
  };
}

// GET /api/calificaciones: reseñas (solo las que tienen texto), de la más reciente a la más vieja.
// `estado` solo cuenta para el admin, que además ve las de títulos dados de baja (moderación).
export function listReviews(
  input: ListRatingsInput,
  canSeeInactive = false,
): Promise<Paginated<RatingView>> {
  const filter = statusFilter(canSeeInactive ? (input.estado ?? "activas") : "activas");
  filter.review = { $type: "string", $ne: "" };
  if (input.titleId) filter.titleId = new Types.ObjectId(input.titleId);
  if (input.userId) filter.userId = input.userId;
  if (input.season !== undefined) filter.season = input.season;
  return paginate(filter, input, { createdAt: -1 }, !canSeeInactive);
}

// GET /api/calificaciones/mias: todas las del usuario (también las que el admin ocultó: siguen siendo suyas),
// de títulos activos, de la última tocada a la más vieja.
export function listMyRatings(
  userId: string,
  input: MyRatingsInput,
): Promise<Paginated<RatingView>> {
  const filter: QueryFilter<IRatingDocument> = { userId };
  if (input.titleId) filter.titleId = new Types.ObjectId(input.titleId);
  if (input.watched !== undefined) filter.watched = input.watched;
  if (input.liked !== undefined) filter.liked = input.liked;
  if (input.watchlist !== undefined) filter.watchlist = input.watchlist;
  return paginate(filter, input, { updatedAt: -1 }, true, input.type);
}

// Lo que las recomendaciones (F8) necesitan de TODAS las calificaciones del usuario, sin paginar.
export function listRatingSignals(
  userId: string,
): Promise<Pick<IRating, "titleId" | "score" | "watched">[]> {
  return Rating.find({ userId }, { _id: 0, titleId: 1, score: 1, watched: 1 }).lean();
}

// Los títulos que el Modo deslizar no vuelve a mostrar (F10): con alguna marca, en el título o en una temporada.
// Una calificación a la que se le sacó todo no cuenta.
export async function listSwipedTitleIds(userId: string): Promise<string[]> {
  const marked: QueryFilter<IRatingDocument>[] = [
    { watched: true },
    { liked: true },
    { watchlist: true },
    { score: { $gte: SCORE_MIN } },
    { review: { $gt: "" } },
  ];
  const ids = await Rating.distinct("titleId", { userId, $or: marked });
  return ids.map(String);
}

// ---- Tendencias de la home (F9, DF45) ----

// Los títulos que más personas puntuaron desde `since`, entre calificaciones visibles. Cuenta personas y no
// calificaciones: puntuar varias temporadas de una serie suma una sola vez. A igualdad, mejor promedio.
export function findTrendingTitles(
  since: Date,
  type: TitleType | undefined,
  limit: number,
): Promise<TitleLean[]> {
  return Rating.aggregate<TitleLean>([
    // 1. Con puntaje, creadas o cambiadas en el período y no ocultas por moderación.
    { $match: { updatedAt: { $gte: since }, score: { $type: "number" }, ...ACTIVE_ONLY } },
    // 2. Una fila por (título, persona).
    { $group: { _id: { titleId: "$titleId", userId: "$userId" }, score: { $avg: "$score" } } },
    // 3. Una fila por título: cuántas personas y qué promedio le pusieron.
    { $group: { _id: "$_id.titleId", people: { $sum: 1 }, average: { $avg: "$score" } } },
    // 4. Se le pega el título, solo si está activo (y es del tipo pedido). $unwind descarta los que quedan sin él.
    {
      $lookup: {
        from: Title.collection.name,
        localField: "_id",
        foreignField: "_id",
        as: "title",
        pipeline: [{ $match: { active: { $ne: false }, ...(type ? { type } : {}) } }],
      },
    },
    { $unwind: "$title" },
    { $sort: { people: -1, average: -1, _id: 1 } },
    { $limit: limit },
    // 5. Sale el título tal cual, con la misma forma que en el catálogo.
    { $replaceRoot: { newRoot: "$title" } },
  ]);
}

// ---- Resumen de la comunidad de un título (o de una temporada) ----

export interface RatingSummary {
  titleId: string;
  season: number | null;
  average: number | null; // promedio de los puntajes (0,5–5), con 2 decimales; null si nadie puntuó
  ratingsCount: number; // cuántas tienen puntaje
  watchedCount: number;
  likedCount: number;
  reviewsCount: number;
  distribution: Record<string, number>; // "0.5" … "5" → cantidad
}

// Todas las estrellas posibles, en orden, para que la distribución siempre traiga las 10 claves.
const SCORE_STEPS = Array.from(
  { length: (SCORE_MAX - SCORE_MIN) * 2 + 1 },
  (_, index) => SCORE_MIN + index * 0.5,
);

export async function getSummary(titleId: string, season: number | null): Promise<RatingSummary> {
  const [result] = await Rating.aggregate<{
    totals: {
      average: number | null;
      ratingsCount: number;
      watchedCount: number;
      likedCount: number;
      reviewsCount: number;
    }[];
    byScore: { _id: number; count: number }[];
  }>([
    { $match: { titleId: new Types.ObjectId(titleId), season, ...ACTIVE_ONLY } },
    {
      $facet: {
        totals: [
          {
            $group: {
              _id: null,
              average: { $avg: "$score" }, // $avg ignora los que no tienen puntaje
              ratingsCount: { $sum: { $cond: [{ $isNumber: "$score" }, 1, 0] } },
              watchedCount: { $sum: { $cond: ["$watched", 1, 0] } },
              likedCount: { $sum: { $cond: ["$liked", 1, 0] } },
              reviewsCount: {
                $sum: { $cond: [{ $gt: [{ $strLenCP: { $ifNull: ["$review", ""] } }, 0] }, 1, 0] },
              },
            },
          },
        ],
        byScore: [
          { $match: { score: { $type: "number" } } },
          { $group: { _id: "$score", count: { $sum: 1 } } },
        ],
      },
    },
  ]);

  const totals = result?.totals[0];
  const counts = new Map((result?.byScore ?? []).map(({ _id, count }) => [_id, count]));
  return {
    titleId,
    season,
    average: totals?.average == null ? null : Math.round(totals.average * 100) / 100,
    ratingsCount: totals?.ratingsCount ?? 0,
    watchedCount: totals?.watchedCount ?? 0,
    likedCount: totals?.likedCount ?? 0,
    reviewsCount: totals?.reviewsCount ?? 0,
    distribution: Object.fromEntries(
      SCORE_STEPS.map((step) => [String(step), counts.get(step) ?? 0]),
    ),
  };
}

// ---- Una calificación ----

export function findRatingById(id: string): Promise<IRatingDocument | null> {
  return Rating.findById(id);
}

export function findOwnRating(
  userId: string,
  titleId: string,
  season: number | null,
): Promise<IRatingDocument | null> {
  return Rating.findOne({ userId, titleId, season });
}

// ¿El título está activo? (las reseñas de un título dado de baja no son públicas)
export async function isTitleActive(titleId: Types.ObjectId): Promise<boolean> {
  return (await Title.exists({ _id: titleId, active: { $ne: false } })) !== null;
}

// Aplica los cambios del body con las reglas de negocio:
// - Puntuar implica haberla visto: si viene score y no viene watched, watched pasa a true.
// - watchedAt: hoy por defecto al marcar "La vi"; si deja de estar vista, se borra.
// - "" o null en review y null en score = sacarlos.
function applyChanges(rating: IRatingDocument, input: UpdateRatingInput): void {
  const { score, review, watchedAt, ...flags } = input;
  rating.set(flags);
  if (score !== undefined) rating.set("score", score ?? undefined);
  if (review !== undefined) rating.set("review", review || undefined);
  if (score != null && input.watched === undefined) rating.set("watched", true);
  if (watchedAt !== undefined) rating.set("watchedAt", watchedAt ? new Date(watchedAt) : null);

  if (!rating.watched) rating.set("watchedAt", null);
  else if (!rating.watchedAt) rating.set("watchedAt", new Date());
}

function isDuplicateKeyError(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === 11000;
}

// PUT /titulo/:titleId: crea (created = true) o actualiza la del usuario para ese título y temporada.
// Una calificación que el admin ocultó sigue oculta aunque el dueño la edite (la moderación no se levanta sola).
export async function upsertRating(
  userId: string,
  title: ITitleDocument,
  input: UpsertRatingInput,
): Promise<{ rating: IRatingDocument; created: boolean }> {
  const { season: rawSeason, ...changes } = input;
  const season = rawSeason ?? null;

  const existing = await findOwnRating(userId, String(title._id), season);
  if (existing) {
    applyChanges(existing, changes);
    return { rating: await existing.save(), created: false };
  }

  const rating = new Rating({ userId, titleId: title._id, season });
  applyChanges(rating, changes);
  try {
    return { rating: await rating.save(), created: true };
  } catch (error) {
    // Dos pedidos a la vez (doble clic): el segundo choca con el índice único y actualiza el que quedó.
    if (isDuplicateKeyError(error)) {
      const saved = await findOwnRating(userId, String(title._id), season);
      if (saved) {
        applyChanges(saved, changes);
        return { rating: await saved.save(), created: false };
      }
    }
    throw error;
  }
}

// POST /: crea la calificación del usuario para ese título y temporada (DF59). Si ya existe NO la toca: devuelve la
// que había con created = false, y el controller responde 409. El admin crea a su nombre, igual que cualquiera.
export async function createRating(
  userId: string,
  title: ITitleDocument,
  input: CreateRatingInput,
): Promise<{ rating: IRatingDocument; created: boolean }> {
  // El título ya se resolvió en el controller: el titleId del body no es un dato de la calificación.
  const { titleId: _titleId, season: rawSeason, ...changes } = input;
  const season = rawSeason ?? null;

  const existing = await findOwnRating(userId, String(title._id), season);
  if (existing) return { rating: existing, created: false };

  const rating = new Rating({ userId, titleId: title._id, season });
  applyChanges(rating, changes);
  try {
    return { rating: await rating.save(), created: true };
  } catch (error) {
    // Dos pedidos a la vez: el segundo choca con el índice único. Tampoco pisa el que quedó.
    if (isDuplicateKeyError(error)) {
      const saved = await findOwnRating(userId, String(title._id), season);
      if (saved) return { rating: saved, created: false };
    }
    throw error;
  }
}

// ¿Ya hay otra calificación del mismo dueño para ese título y temporada? (la propia no cuenta)
export function findOtherRatingOfOwner(
  rating: IRatingDocument,
  titleId: string,
  season: number | null,
): Promise<IRatingDocument | null> {
  return Rating.findOne({ userId: rating.userId, titleId, season, _id: { $ne: rating._id } });
}

// A dónde queda la calificación después de un PATCH: el título y la temporada que vienen en el body; lo que no
// viene se queda como estaba. Salvo que cambie el título sin decir la temporada: pasa al título completo (null).
export function resolveTarget(
  rating: IRatingDocument,
  input: UpdateRatingInput,
): { titleId: string; season: number | null } {
  const titleId = input.titleId !== undefined ? input.titleId : String(rating.titleId);
  const titleChanges = titleId !== String(rating.titleId);
  const season =
    input.season !== undefined ? input.season : titleChanges ? null : (rating.season ?? null);
  return { titleId, season };
}

// PATCH /:id (el dueño o un admin). Con titleId o season la mueve a otro título u otra temporada (DF61): el controller
// ya validó el destino. Devuelve null si justo en ese momento otro pedido ocupó el lugar (índice único): el
// controller responde 409.
export async function updateRating(
  rating: IRatingDocument,
  input: UpdateRatingInput,
): Promise<IRatingDocument | null> {
  const { titleId, season } = resolveTarget(rating, input);
  const { titleId: _titleId, season: _season, ...changes } = input;
  if (titleId !== String(rating.titleId)) rating.set("titleId", new Types.ObjectId(titleId));
  rating.set("season", season);
  applyChanges(rating, changes);
  try {
    return await rating.save();
  } catch (error) {
    if (isDuplicateKeyError(error)) return null;
    throw error;
  }
}

// Baja lógica (moderación del admin): oculta la calificación. Repetirla no cambia la fecha de la primera baja.
export async function deactivateRating(rating: IRatingDocument): Promise<IRatingDocument> {
  if (!rating.active) return rating;
  rating.set({ active: false, deletedAt: new Date() });
  return rating.save();
}

export async function restoreRating(rating: IRatingDocument): Promise<IRatingDocument> {
  if (rating.active) return rating;
  rating.set({ active: true, deletedAt: null });
  return rating.save();
}

// Baja física: eliminación definitiva.
export async function deleteRating(rating: IRatingDocument): Promise<void> {
  await rating.deleteOne();
}

// Al borrar un título para siempre, sus calificaciones quedarían apuntando a la nada: se borran con él.
export async function deleteRatingsOfTitle(titleId: Types.ObjectId): Promise<number> {
  const { deletedCount } = await Rating.deleteMany({ titleId });
  return deletedCount;
}
