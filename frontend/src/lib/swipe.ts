// Reglas del Modo deslizar (F10, DF52), sin React: qué se marca, cuándo una calificación quedó vacía y cuándo un
// arrastre cuenta para pasar de tarjeta.
import type { Rating, RatingPayload } from "../types/rating";
import type { TitleType } from "./titles";

export type DeckType = TitleType | "all";

// Los botones de arriba, en el orden de la fila (la tecla 1 es el primero).
export const MARK_BUTTONS = ["watched", "watchlist", "liked", "list"] as const;
export type MarkButton = (typeof MARK_BUTTONS)[number];

// Con tantas tarjetas (o menos) se pide el lote siguiente.
export const REFILL_AT = 5;

// Cuántos ids de tarjetas ya pasadas acepta el backend en `exclude` (van las últimas).
export const EXCLUDE_MAX = 200;

// Lo que cambian los botones de la tarjeta (el PUT va siempre con season: null).
export type MarkChanges = Pick<RatingPayload, "watched" | "liked" | "watchlist" | "score">;

// Sin ninguna marca no queda nada que guardar: se borra.
export const isEmptyRating = (rating: Rating): boolean =>
  !rating.watched && !rating.liked && !rating.watchlist && rating.score == null && !rating.review;

// La calificación como va a quedar, para prender o apagar el botón sin esperar al backend.
export const withChanges = (rating: Rating | null, changes: MarkChanges): Rating => {
  const { score, ...flags } = changes;
  const next = { watched: false, liked: false, watchlist: false, ...rating, ...flags } as Rating;
  if (score !== undefined) next.score = score ?? undefined;
  return next;
};

// Lo que se guarda al confirmar "Ya la vi": sin estrellas (0) no se manda puntaje, salvo que hubiera uno y lo hayan
// sacado.
export const watchedChanges = (score: number, previous: number | undefined): MarkChanges => ({
  watched: true,
  score: score || (previous != null ? null : undefined),
});

// Distancia en px a partir de la cual soltar la tarjeta pasa a la siguiente.
export const SWIPE_DISTANCE = 90;

// Para qué lado se arrastró: los dos pasan a la siguiente, cambia hacia dónde sale la tarjeta. Si se movió más en
// vertical o menos de `min` px, no cuenta.
export type Direction = "left" | "right";

export const dragDirection = (x: number, y: number, min = SWIPE_DISTANCE): Direction | null => {
  if (Math.abs(x) < Math.abs(y) || Math.abs(x) < min) return null;
  return x > 0 ? "right" : "left";
};
