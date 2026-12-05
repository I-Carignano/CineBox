// Resumen del perfil del usuario logueado (F7, DF41): contadores y nivel. Sin HTTP: el controller lee la sesión.
// Todo se calcula con los datos que ya existen (calificaciones y listas); no se guarda nada nuevo.
// Los contadores cuentan TÍTULOS distintos (una serie con tres temporadas vistas es un título visto, no tres) y
// solo de títulos activos, igual que las pestañas del perfil (las calificaciones de un título dado de baja no se ven).
// Los "No me interesa" (DF51) no cuentan para nada.
import Rating from "../models/Rating.js";
import List from "../models/List.js";
import Title from "../models/Title.js";
import { NOT_DISMISSED } from "./ratings.service.js";

// ---- Nivel (DF41): por cantidad de títulos vistos ----
// Un solo lugar con la regla: el front solo la muestra. `from` = los títulos vistos con los que se llega al nivel.
export const LEVELS = [
  { key: "espectador", name: "Espectador", from: 0 },
  { key: "aficionado", name: "Aficionado", from: 10 },
  { key: "cinefilo", name: "Cinéfilo", from: 30 },
  { key: "erudito", name: "Erudito", from: 100 },
  { key: "leyenda", name: "Leyenda", from: 250 },
] as const;

export interface ProfileLevel {
  key: string;
  name: string;
  points: number; // títulos vistos
  from: number; // piso del nivel actual
  next: { key: string; name: string; at: number } | null; // null en el último nivel
  percent: number; // 0–100: avance dentro del nivel actual hacia el siguiente (100 en el último)
}

export function levelFor(watched: number): ProfileLevel {
  // El último nivel cuyo piso se alcanzó (LEVELS está ordenado de menor a mayor).
  let index = 0;
  LEVELS.forEach((level, position) => {
    if (watched >= level.from) index = position;
  });
  const current = LEVELS[index];
  const next = LEVELS[index + 1];
  return {
    key: current.key,
    name: current.name,
    points: watched,
    from: current.from,
    next: next ? { key: next.key, name: next.name, at: next.from } : null,
    percent: next ? Math.floor(((watched - current.from) / (next.from - current.from)) * 100) : 100,
  };
}

// ---- Contadores ----

export interface ProfileCounts {
  watched: number; // títulos vistos
  watchlist: number; // títulos en "Para ver"
  liked: number; // títulos con "Me gusta"
  reviews: number; // reseñas públicas (con texto y sin ocultar por un moderador)
  lists: number; // listas propias, públicas y privadas
}

// 1 si el campo (booleano) está en true en alguna de las calificaciones del título (el título y sus temporadas).
const anyTrue = (field: string) => ({ $max: { $cond: [`$${field}`, 1, 0] } });

export async function getProfileCounts(userId: string): Promise<ProfileCounts> {
  const [ratings, lists] = await Promise.all([
    Rating.aggregate<{ watched: number; watchlist: number; liked: number; reviews: number }>([
      { $match: { userId, ...NOT_DISMISSED } },
      // Solo de títulos activos (los de baja no se ven en el perfil), como /calificaciones/mias.
      {
        $lookup: {
          from: Title.collection.name,
          localField: "titleId",
          foreignField: "_id",
          as: "titleState",
          pipeline: [{ $project: { active: 1 } }],
        },
      },
      { $match: { "titleState.active": { $ne: false }, "titleState.0": { $exists: true } } },
      // Una fila por título: "visto" en cualquiera de sus temporadas cuenta como un título visto.
      {
        $group: {
          _id: "$titleId",
          watched: anyTrue("watched"),
          watchlist: anyTrue("watchlist"),
          liked: anyTrue("liked"),
          // Las reseñas sí se cuentan una por una (una por temporada), como las lista la pestaña "Reseñas".
          reviews: {
            $sum: {
              $cond: [
                { $and: [{ $ne: ["$active", false] }, { $gt: [{ $strLenCP: { $ifNull: ["$review", ""] } }, 0] }] },
                1,
                0,
              ],
            },
          },
        },
      },
      {
        $group: {
          _id: null,
          watched: { $sum: "$watched" },
          watchlist: { $sum: "$watchlist" },
          liked: { $sum: "$liked" },
          reviews: { $sum: "$reviews" },
        },
      },
    ]),
    List.countDocuments({ ownerId: userId }),
  ]);

  const totals = ratings[0];
  return {
    watched: totals?.watched ?? 0,
    watchlist: totals?.watchlist ?? 0,
    liked: totals?.liked ?? 0,
    reviews: totals?.reviews ?? 0,
    lists,
  };
}
