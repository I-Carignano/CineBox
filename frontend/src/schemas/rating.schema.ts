// Schema del formulario de la reseña propia ("Tu nota" en el detalle y en la temporada). Espeja las reglas de
// backend/src/schemas/rating.schema.ts: reseña de hasta 2000 y fecha AAAA-MM-DD no futura. El puntaje y los
// botones Me gusta / Ya la vi / Para ver no van acá: se guardan solos al tocarlos (RatingActions y RatingEditor).
// El DateInput entrega "" cuando está vacío: "" = sin fecha (el backend pone hoy si está marcada como vista).
import { z } from "zod";
import { isoToDate } from "../lib/dates";
import { REVIEW_MAX, todayISO } from "../lib/ratings";
import type { CreateRatingPayload, Rating, RatingPayload } from "../types/rating";

export const reviewFormSchema = z.object({
  review: z.string().trim().max(REVIEW_MAX, `La reseña admite hasta ${REVIEW_MAX} caracteres`),
  hasSpoilers: z.boolean(),
  watchedAt: z
    .string()
    .refine(
      (value) => value === "" || isoToDate(value) !== null,
      "La fecha no es válida: escribila como dd/mm/aaaa (por ejemplo, 31/03/2026)",
    )
    .refine(
      (value) => value === "" || value <= todayISO(),
      "La fecha en que la viste no puede ser futura",
    ),
});

export type ReviewFormValues = z.infer<typeof reviewFormSchema>;

// El "hoy" que pone el backend es un instante en UTC: a la noche en Argentina ya es mañana en UTC. Se recorta
// a hoy local para que el formulario no lo tome como fecha futura al volver a guardar.
const toDateInput = (iso: string): string => {
  const date = iso.slice(0, 10);
  const today = todayISO();
  return date > today ? today : date;
};

// Valores del formulario a partir de la calificación propia (o vacíos si todavía no hay).
export const toReviewFormValues = (rating: Rating | null): ReviewFormValues => ({
  review: rating?.review ?? "",
  hasSpoilers: rating?.hasSpoilers ?? false,
  watchedAt: rating?.watchedAt ? toDateInput(rating.watchedAt) : "",
});

// Body del PUT de la reseña: null = sacarla. La fecha solo se manda si está marcada como vista (si no, 400).
export const toReviewPayload = (
  values: ReviewFormValues,
  season: number | null,
  watched: boolean,
): RatingPayload => {
  const review = values.review.trim();
  return {
    season,
    review: review || null,
    hasSpoilers: review ? values.hasSpoilers : false,
    ...(watched ? { watchedAt: values.watchedAt || null } : {}),
  };
};

// ---- Panel de admin (DF60): alta y edición de una reseña (calificación) ----
// Más completo que el de "Tu nota": acá se elige el título (y la temporada) y se cargan todos los datos juntos.
// Espeja backend/src/schemas/rating.schema.ts: puntaje de 0,5 a 5 en pasos de 0,5 (0 = sin puntaje), reseña de hasta
// 2000, y la fecha solo si está marcada como vista.
const dateField = z
  .string()
  .refine(
    (value) => value === "" || isoToDate(value) !== null,
    "La fecha no es válida: escribila como dd/mm/aaaa (por ejemplo, 31/03/2026)",
  )
  .refine(
    (value) => value === "" || value <= todayISO(),
    "La fecha en que la viste no puede ser futura",
  );

export const adminReviewFormSchema = z
  .object({
    titleId: z.string().regex(/^[0-9a-fA-F]{24}$/, "Elegí un título"),
    // "" = la película o la serie completa; un número (como texto, viene de un <select>) = esa temporada.
    season: z.string(),
    score: z.number().min(0).max(5),
    review: z.string().trim().max(REVIEW_MAX, `La reseña admite hasta ${REVIEW_MAX} caracteres`),
    watched: z.boolean(),
    liked: z.boolean(),
    watchlist: z.boolean(),
    hasSpoilers: z.boolean(),
    watchedAt: dateField,
  })
  .refine(
    (values) =>
      values.score > 0 ||
      values.review.trim() !== "" ||
      values.watched ||
      values.liked ||
      values.watchlist,
    {
      error: "Cargá al menos un dato: puntaje, reseña o alguna marca (la vi, me gusta, para ver)",
      path: ["review"],
    },
  );

export type AdminReviewFormValues = z.infer<typeof adminReviewFormSchema>;

export const emptyAdminReview: AdminReviewFormValues = {
  titleId: "",
  season: "",
  score: 0,
  review: "",
  watched: false,
  liked: false,
  watchlist: false,
  hasSpoilers: false,
  watchedAt: "",
};

// Valores del formulario a partir de una calificación existente (editar).
export const toAdminReviewFormValues = (rating: Rating): AdminReviewFormValues => ({
  titleId: rating.titleId,
  season: rating.season === null ? "" : String(rating.season),
  score: rating.score ?? 0,
  review: rating.review ?? "",
  watched: rating.watched,
  liked: rating.liked,
  watchlist: rating.watchlist,
  hasSpoilers: rating.hasSpoilers,
  watchedAt: rating.watchedAt ? toDateInput(rating.watchedAt) : "",
});

// Lo que se manda, igual para el POST y el PATCH (menos titleId y season, que son la clave y solo van al crear).
// Puntuar implica haberla visto (lo mismo que hace el backend cuando no se manda `watched`). La fecha solo va si está
// vista (si no, 400); vacía = hoy (lo pone el backend). null = sacar el puntaje, la reseña o la fecha.
export const toAdminReviewPayload = (
  values: AdminReviewFormValues,
): Omit<RatingPayload, "season"> => {
  const review = values.review.trim();
  const watched = values.watched || values.score > 0;
  return {
    score: values.score > 0 ? values.score : null,
    review: review || null,
    hasSpoilers: review ? values.hasSpoilers : false,
    watched,
    liked: values.liked,
    watchlist: values.watchlist,
    ...(watched ? { watchedAt: values.watchedAt || null } : {}),
  };
};

export const toCreateRatingPayload = (values: AdminReviewFormValues): CreateRatingPayload => ({
  titleId: values.titleId,
  season: values.season === "" ? null : Number(values.season),
  ...toAdminReviewPayload(values),
});
