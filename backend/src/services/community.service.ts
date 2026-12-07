// Comunidad (DF72): reseñas recientes, listas destacadas, críticos y perfiles públicos. SOLO LECTURA y sobre datos que
// ya existen (calificaciones con reseña, listas públicas, usuarios de Better Auth y el nivel de DF41): no hay modelos
// ni colecciones nuevos. Sin HTTP: los controllers solo leen la query y mandan lo que devuelve esto.
// Reglas:
//   - Privacidad: el usuario sale SIEMPRE de toPublicUser (lib/public-users.ts: id, nombre, @usuario y foto). Nunca el
//     email, el rol ni las sesiones. Listas privadas, nunca.
//   - Solo se muestra lo de usuarios activos: los eliminados (DF36) y los dados de baja (ban) no aparecen, aunque sus
//     reseñas y listas públicas sigan existiendo para la moderación.
//   - Reseñas: activas, con texto y de títulos activos. Listas: públicas, activas y con al menos un título visible.
// Rendimiento: primero se averigua qué autores son válidos (una consulta a "user" por pedido) y después una sola
// aggregation sobre calificaciones o listas, con el $lookup de títulos por _id (indexado) y $facet para el total.
import { QueryFilter, Types } from "mongoose";
import { findActivePublicUser, findPublicUsers, PublicUser } from "../lib/public-users.js";
import List from "../models/List.js";
import Rating, { IRatingDocument } from "../models/Rating.js";
import Title from "../models/Title.js";
import type { TitleType } from "../schemas/title.schema.js";
import { Paginated } from "../types/pagination.types.js";
import { ListPlain, toSummaries } from "./lists.service.js";
import { LEVELS, levelFor } from "./profile.service.js";

export const REVIEW_TEXT_MAX = 280; // las reseñas largas se recortan (el texto entero está en el detalle del título)
export const PROFILE_REVIEWS = 10; // últimas reseñas del perfil público
export const PROFILE_LISTS = 12; // listas públicas del perfil público
export const HOME_REVIEWS = 6;
export const HOME_LISTS = 4;
export const HOME_CRITICS = 5;

// ---- Formas de salida ----

export interface CommunityUser extends PublicUser {
  level: { key: string; name: string }; // el nivel de DF41 (por títulos vistos)
}

export interface CommunityReview {
  id: string;
  score: number | null;
  text: string;
  truncated: boolean; // true = el texto se recortó
  hasSpoilers: boolean;
  season: number | null; // null = el título completo; un número = esa temporada
  createdAt: Date;
  title: {
    id: string;
    title: string;
    posterUrl: string | null;
    year: number | null;
    type: TitleType;
  };
  author: CommunityUser;
}

export interface CommunityList {
  id: string;
  name: string;
  description: string | null;
  updatedAt: Date;
  itemsCount: number; // títulos visibles (los dados de baja no cuentan)
  posters: string[]; // hasta 4
  owner: PublicUser;
}

export interface CommunityCounts {
  watched: number; // títulos vistos
  reviews: number; // reseñas públicas
  lists: number; // listas públicas con algún título visible
}

export interface CommunityCritic extends CommunityUser {
  counts: CommunityCounts;
}

export interface CommunityProfile extends CommunityUser {
  memberSince: Date | null;
  counts: CommunityCounts;
  reviews: Omit<CommunityReview, "author">[]; // las últimas
  lists: Omit<CommunityList, "owner">[]; // las públicas, de la última tocada a la más vieja
}

// ---- Contadores y nivel ----

// Los títulos activos de una lista (por _id, indexado): con su tamaño se ordena y se cuenta, así el `itemsCount` que se
// muestra es el mismo con el que se ordena. Una lista sin ningún título visible no es "destacada" ni cuenta.
const VISIBLE_TITLES = {
  $lookup: {
    from: Title.collection.name,
    localField: "items.titleId",
    foreignField: "_id",
    as: "visible",
    pipeline: [{ $match: { active: { $ne: false } } }, { $project: { _id: 1 } }],
  },
};

const NO_STATS: CommunityCounts = { watched: 0, reviews: 0, lists: 0 };
const REVIEW_FILTER: QueryFilter<IRatingDocument> = {
  active: { $ne: false },
  review: { $type: "string", $ne: "" },
};

// Títulos vistos y reseñas (como en el perfil, DF41: títulos distintos y activos) y listas públicas (con algún título
// visible, las mismas que se muestran) de esos usuarios;
// con `null`, de todos. Una aggregation sobre calificaciones y otra sobre listas, sin importar cuántos ids haya.
async function getUserCounts(userIds: string[] | null): Promise<Map<string, CommunityCounts>> {
  const [ratings, lists] = await Promise.all([
    Rating.aggregate<{ _id: string; watched: number; reviews: number }>([
      {
        $match: {
          ...(userIds ? { userId: { $in: userIds } } : {}),
          // Solo lo que cuenta: vistas o con reseña (el resto no suma nada y no vale la pena buscar su título).
          $or: [{ watched: true }, { review: { $type: "string", $ne: "" } }],
        },
      },
      {
        $lookup: {
          from: Title.collection.name,
          localField: "titleId",
          foreignField: "_id",
          as: "titleState",
          pipeline: [{ $match: { active: { $ne: false } } }, { $project: { _id: 1 } }],
        },
      },
      { $match: { "titleState.0": { $exists: true } } },
      // Una fila por usuario y título: visto en cualquiera de sus temporadas = un título visto.
      {
        $group: {
          _id: { userId: "$userId", titleId: "$titleId" },
          watched: { $max: { $cond: ["$watched", 1, 0] } },
          reviews: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $ne: ["$active", false] },
                    { $gt: [{ $strLenCP: { $ifNull: ["$review", ""] } }, 0] },
                  ],
                },
                1,
                0,
              ],
            },
          },
        },
      },
      {
        $group: {
          _id: "$_id.userId",
          watched: { $sum: "$watched" },
          reviews: { $sum: "$reviews" },
        },
      },
    ]),
    List.aggregate<{ _id: string; count: number }>([
      {
        $match: {
          isPublic: true,
          active: { $ne: false },
          ...(userIds ? { ownerId: { $in: userIds } } : {}),
        },
      },
      VISIBLE_TITLES,
      { $match: { "visible.0": { $exists: true } } },
      { $group: { _id: "$ownerId", count: { $sum: 1 } } },
    ]),
  ]);

  const result = new Map<string, CommunityCounts>();
  const entry = (id: string) => {
    let found = result.get(id);
    if (!found) result.set(id, (found = { ...NO_STATS }));
    return found;
  };
  for (const row of ratings)
    Object.assign(entry(row._id), { watched: row.watched, reviews: row.reviews });
  for (const row of lists) entry(row._id).lists = row.count;
  return result;
}

const toCommunityUser = (user: PublicUser, counts: CommunityCounts | undefined): CommunityUser => {
  const { key, name } = levelFor(counts?.watched ?? 0);
  return { ...user, level: { key, name } };
};

// ---- Reseñas ----

interface ReviewRow {
  _id: Types.ObjectId;
  userId: string;
  season: number | null;
  score?: number;
  review: string;
  hasSpoilers: boolean;
  createdAt: Date;
  title: {
    _id: Types.ObjectId;
    title: string;
    posterUrl?: string;
    releaseDate?: Date;
    type: TitleType;
  }[];
}

// Recorta por caracteres (no por unidades de UTF-16: un emoji no se parte a la mitad).
function clip(text: string): { text: string; truncated: boolean } {
  const chars = [...text];
  if (chars.length <= REVIEW_TEXT_MAX) return { text, truncated: false };
  return { text: `${chars.slice(0, REVIEW_TEXT_MAX).join("").trimEnd()}…`, truncated: true };
}

const toReview = (row: ReviewRow) => {
  const title = row.title[0];
  return {
    id: String(row._id),
    score: row.score ?? null,
    ...clip(row.review),
    hasSpoilers: row.hasSpoilers,
    season: row.season ?? null,
    createdAt: row.createdAt,
    title: {
      id: String(title._id),
      title: title.title,
      posterUrl: title.posterUrl ?? null,
      year: title.releaseDate ? title.releaseDate.getUTCFullYear() : null,
      type: title.type,
    },
  };
};

const emptyPage = <T>(page: number, limit: number): Paginated<T> => ({
  data: [],
  meta: { total: 0, page, limit, totalPages: 0 },
});

interface ReviewsInput {
  page: number;
  limit: number;
  type?: TitleType;
  userId?: string; // solo las de este usuario (perfil público)
}

// Reseñas recientes, de la más nueva a la más vieja (createdAt, como GET /api/calificaciones).
export async function listCommunityReviews({
  page,
  limit,
  type,
  userId,
}: ReviewsInput): Promise<Paginated<CommunityReview>> {
  const base: QueryFilter<IRatingDocument> = { ...REVIEW_FILTER, ...(userId ? { userId } : {}) };
  // 1) Qué autores se muestran: los que existen y no están dados de baja.
  const authorIds = userId ? [userId] : await Rating.distinct("userId", base);
  const authors = await findPublicUsers(authorIds, { activeOnly: true });
  if (authors.size === 0) return emptyPage(page, limit);

  // 2) Una sola aggregation: se proyecta antes de ordenar (el texto se corta ahí mismo) y el título activo
  // (y del tipo pedido) se busca por _id.
  const [result] = await Rating.aggregate<{ data: ReviewRow[]; total: { count: number }[] }>([
    { $match: { ...base, userId: { $in: [...authors.keys()] } } },
    {
      $project: {
        userId: 1,
        titleId: 1,
        season: 1,
        score: 1,
        hasSpoilers: 1,
        createdAt: 1,
        review: { $substrCP: ["$review", 0, REVIEW_TEXT_MAX * 4] },
      },
    },
    // _id de desempate: si no, dos reseñas del mismo momento podrían repetirse entre páginas.
    { $sort: { createdAt: -1, _id: -1 } },
    {
      $lookup: {
        from: Title.collection.name,
        localField: "titleId",
        foreignField: "_id",
        as: "title",
        pipeline: [
          { $match: { active: { $ne: false }, ...(type ? { type } : {}) } },
          { $project: { title: 1, posterUrl: 1, releaseDate: 1, type: 1 } },
        ],
      },
    },
    { $match: { "title.0": { $exists: true } } },
    {
      $facet: {
        data: [{ $skip: (page - 1) * limit }, { $limit: limit }],
        total: [{ $count: "count" }],
      },
    },
  ]);

  const rows = result?.data ?? [];
  const total = result?.total[0]?.count ?? 0;
  const counts = await getUserCounts([...new Set(rows.map((row) => row.userId))]);
  return {
    data: rows.map((row) => ({
      ...toReview(row),
      author: toCommunityUser(authors.get(row.userId)!, counts.get(row.userId)),
    })),
    meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
  };
}

// ---- Listas ----

interface ListsInput {
  page: number;
  limit: number;
  ownerId?: string; // solo las de este usuario (perfil público)
}

const toCommunityList = (list: Awaited<ReturnType<typeof toSummaries>>[number]): CommunityList => ({
  id: String(list._id),
  name: list.name,
  description: list.description ?? null,
  updatedAt: list.updatedAt,
  itemsCount: list.itemsCount,
  posters: list.posters,
  owner: list.owner,
});

// Listas públicas destacadas: las que más títulos visibles tienen y, a igualdad, las tocadas más hace poco. Las
// privadas, las ocultas por un admin, las vacías y las de usuarios eliminados o dados de baja no entran.
export async function listCommunityLists({
  page,
  limit,
  ownerId,
}: ListsInput): Promise<Paginated<CommunityList>> {
  const base = { isPublic: true, active: { $ne: false }, ...(ownerId ? { ownerId } : {}) };
  const ownerIds = ownerId ? [ownerId] : await List.distinct("ownerId", base);
  const owners = await findPublicUsers(ownerIds, { activeOnly: true });
  if (owners.size === 0) return emptyPage(page, limit);

  // Se ordena por los títulos visibles (ver VISIBLE_TITLES).
  const [result] = await List.aggregate<{
    data: { _id: Types.ObjectId }[];
    total: { count: number }[];
  }>([
    { $match: { ...base, ownerId: { $in: [...owners.keys()] } } },
    VISIBLE_TITLES,
    { $project: { updatedAt: 1, visibleCount: { $size: "$visible" } } },
    { $match: { visibleCount: { $gte: 1 } } },
    { $sort: { visibleCount: -1, updatedAt: -1, _id: 1 } },
    {
      $facet: {
        data: [{ $skip: (page - 1) * limit }, { $limit: limit }],
        total: [{ $count: "count" }],
      },
    },
  ]);

  const ids = result?.data.map((row) => row._id) ?? [];
  const total = result?.total[0]?.count ?? 0;
  // Las listas en sí, con el dueño y los pósters que ya arma GET /api/listas (toSummaries), en el orden de arriba.
  const found = ids.length ? await List.find({ _id: { $in: ids } }).lean<ListPlain[]>() : [];
  const byId = new Map((await toSummaries(found)).map((list) => [String(list._id), list]));
  return {
    data: ids.flatMap((id) => {
      const list = byId.get(String(id));
      return list ? [toCommunityList(list)] : [];
    }),
    meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
  };
}

// ---- Críticos ----

const levelRank = (watched: number) => LEVELS.findIndex(({ key }) => key === levelFor(watched).key);

// Ranking de usuarios con al menos una reseña: primero el nivel más alto (DF41), después más reseñas, más títulos
// vistos y, a igualdad, el id (así el orden es siempre el mismo).
export async function listCritics(limit: number): Promise<CommunityCritic[]> {
  const counts = await getUserCounts(null);
  const candidates = [...counts].filter(([, one]) => one.reviews > 0);
  const users = await findPublicUsers(
    candidates.map(([id]) => id),
    { activeOnly: true },
  );
  return candidates
    .filter(([id]) => users.has(id))
    .sort(
      ([idA, a], [idB, b]) =>
        levelRank(b.watched) - levelRank(a.watched) ||
        b.reviews - a.reviews ||
        b.watched - a.watched ||
        idA.localeCompare(idB),
    )
    .slice(0, limit)
    .map(([id, one]) => ({ ...toCommunityUser(users.get(id)!, one), counts: one }));
}

// ---- Perfil público ----

// null si el usuario no existe, se eliminó o está dado de baja (404).
export async function getCommunityProfile(id: string): Promise<CommunityProfile | null> {
  const found = await findActivePublicUser(id);
  if (!found) return null;

  const [counts, reviews, lists] = await Promise.all([
    getUserCounts([id]),
    listCommunityReviews({ page: 1, limit: PROFILE_REVIEWS, userId: id }),
    listCommunityLists({ page: 1, limit: PROFILE_LISTS, ownerId: id }),
  ]);
  const own = counts.get(id) ?? { ...NO_STATS };
  return {
    ...toCommunityUser(found.user, own),
    memberSince: found.createdAt,
    counts: own,
    // El autor y el dueño son el mismo perfil: no se repiten en cada renglón.
    reviews: reviews.data.map(({ author: _author, ...review }) => review),
    lists: lists.data.map(({ owner: _owner, ...list }) => list),
  };
}

// ---- Resumen del inicio ----

export async function getHomeCommunity() {
  const [reviews, lists, critics] = await Promise.all([
    listCommunityReviews({ page: 1, limit: HOME_REVIEWS }),
    listCommunityLists({ page: 1, limit: HOME_LISTS }),
    listCritics(HOME_CRITICS),
  ]);
  return { data: { reviews: reviews.data, lists: lists.data, critics } };
}
