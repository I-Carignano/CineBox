// Schema del formulario de la reseña propia ("Tu nota" en el detalle y en la temporada). Espeja las reglas de
// backend/src/schemas/rating.schema.ts: reseña de hasta 2000 y fecha AAAA-MM-DD no futura. El puntaje y los
// botones Me gusta / Ya la vi / Para ver no van acá: se guardan solos al tocarlos (RatingActions y RatingEditor).
// El DateInput entrega "" cuando está vacío: "" = sin fecha (el backend pone hoy si está marcada como vista).
import { z } from "zod";
import { isoToDate } from "../lib/dates";
import { REVIEW_MAX, todayISO } from "../lib/ratings";
import type { Rating, RatingPayload } from "../types/rating";

export const reviewFormSchema = z.object({
  review: z.string().trim().max(REVIEW_MAX, `La reseña admite hasta ${REVIEW_MAX} caracteres`),
  hasSpoilers: z.boolean(),
  watchedAt: z
    .string()
    .refine((value) => value === "" || isoToDate(value) !== null, "La fecha no es válida: escribila como dd/mm/aaaa (por ejemplo, 31/03/2026)")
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
