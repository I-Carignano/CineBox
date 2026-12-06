// Misma forma que las respuestas de /api/calificaciones (backend: models/Rating.ts y services/ratings.service.ts).
import type { TitleStatus, TitleType } from "../lib/titles";

// La calificación tal como está en la base (así viene `mia` en el resumen).
export interface Rating {
  _id: string;
  userId: string;
  titleId: string;
  season: number | null; // null = la película o serie completa
  score?: number; // 0,5 a 5 en pasos de 0,5
  watched: boolean;
  liked: boolean;
  watchlist: boolean;
  review?: string;
  hasSpoilers: boolean;
  watchedAt: string | null; // ISO
  active: boolean; // false = oculta por un admin (moderación)
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

// Datos públicos del autor: nunca email ni rol. Todo null si el usuario se eliminó.
export interface RatingAuthor {
  id: string;
  name: string | null;
  username: string | null;
  image: string | null;
}

export interface RatingTitleRef {
  _id: string;
  title: string;
  posterUrl: string | null;
  type: TitleType;
}

// Lo que devuelven los listados, el GET por id y las escrituras.
export interface RatingView extends Rating {
  author: RatingAuthor;
  title: RatingTitleRef | null;
}

// GET /calificaciones/titulo/:titleId/resumen
export interface RatingSummary {
  titleId: string;
  season: number | null;
  average: number | null;
  ratingsCount: number;
  watchedCount: number;
  likedCount: number;
  reviewsCount: number;
  distribution: Record<string, number>; // "0.5" … "5" → cantidad
  mia: Rating | null; // la propia (null sin sesión o si no calificó)
}

// Body de PUT /calificaciones/titulo/:titleId. null en score / review / watchedAt = sacarlos.
export interface RatingPayload {
  season?: number | null;
  score?: number | null;
  watched?: boolean;
  liked?: boolean;
  watchlist?: boolean;
  review?: string | null;
  hasSpoilers?: boolean;
  watchedAt?: string | null; // AAAA-MM-DD
}

// Body de POST /calificaciones (DF59): lo mismo que el upsert, con el título en el body. 409 si ya existe la de ese
// título y temporada.
export interface CreateRatingPayload extends RatingPayload {
  titleId: string;
}

// Body de PATCH /calificaciones/:id: lo de siempre y, desde DF61, titleId (y season) para moverla a otro título.
export interface UpdateRatingPayload extends RatingPayload {
  titleId?: string;
}

// GET /calificaciones (reseñas públicas; estado solo cuenta para el admin).
export interface ReviewFilters {
  page: number;
  limit: number;
  titleId?: string;
  userId?: string;
  season?: number;
  estado?: TitleStatus;
}

// GET /calificaciones/mias
export interface MyRatingsFilters {
  page: number;
  limit: number;
  titleId?: string;
  watched?: boolean;
  liked?: boolean;
  watchlist?: boolean;
  type?: TitleType; // película o serie (filtro del perfil, F7 DF41)
}
