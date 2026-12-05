// Schemas de Zod de calificaciones (PLAN §1.2): el body del upsert y del PATCH, y las queries de los listados,
// del resumen y de la baja. Mismo estilo que títulos: strictObject (un campo desconocido como userId o active
// da 400) y sin .default() en lo que se crea o edita (los defaults viven en el modelo).
import { z } from "zod";
import { booleanParam, TITLE_STATUSES, TITLE_TYPES } from "./title.schema.js";

z.config(z.locales.es());

export const SCORE_MIN = 0.5;
export const SCORE_MAX = 5;
export const REVIEW_MAX = 2000;

// Mismo filtro de baja lógica que títulos (DF27): solo un admin puede pedir inactivas o todas.
export const RATING_STATUSES = TITLE_STATUSES;
export type RatingStatus = (typeof RATING_STATUSES)[number];

const unknownFieldError = (issue: { code: string; keys?: string[] }) =>
  issue.code === "unrecognized_keys" ? `Campo no permitido: ${(issue.keys ?? []).join(", ")}` : undefined;

// Id de Mongo (24 caracteres hexadecimales) en la query string.
const objectIdParam = (label: string) =>
  z
    .string()
    .trim()
    .regex(/^[0-9a-fA-F]{24}$/, `${label} no es un id válido`)
    .optional();

// 0,5 a 5 en pasos de 0,5. null = sacar el puntaje (podés marcar "la vi" sin puntuar).
const scoreSchema = z
  .number({ error: "El puntaje tiene que ser un número" })
  .min(SCORE_MIN, `El puntaje mínimo es ${SCORE_MIN}`)
  .max(SCORE_MAX, `El puntaje máximo es ${SCORE_MAX}`)
  .refine((value) => Number.isInteger(value * 2), "El puntaje va en pasos de 0,5 (ej.: 3 o 3,5)")
  .nullable();

// AAAA-MM-DD que no sea futura (se compara contra el día de hoy en UTC, que nunca queda atrás del de Argentina).
const watchedAtSchema = z.iso
  .date({ error: "La fecha en que la viste tiene que ser AAAA-MM-DD" })
  .refine((value) => value <= new Date().toISOString().slice(0, 10), "La fecha en que la viste no puede ser futura")
  .nullable();

// Lo que el dueño puede cambiar de su calificación. El season no está: es parte de la clave (va en el upsert).
const ratingFields = {
  score: scoreSchema.optional(),
  watched: z.boolean({ error: '"La vi" tiene que ser true o false' }).optional(),
  liked: z.boolean({ error: '"Me gusta" tiene que ser true o false' }).optional(),
  watchlist: z.boolean({ error: '"Para ver" tiene que ser true o false' }).optional(),
  // "" o null = sacar la reseña.
  review: z
    .string({ error: "La reseña tiene que ser texto" })
    .trim()
    .max(REVIEW_MAX, `La reseña admite hasta ${REVIEW_MAX} caracteres`)
    .nullable()
    .optional(),
  hasSpoilers: z.boolean({ error: '"Tiene spoilers" tiene que ser true o false' }).optional(),
  watchedAt: watchedAtSchema.optional(),
  // "No me interesa" (DF51). false = deshacerlo.
  dismissed: z.boolean({ error: '"No me interesa" tiene que ser true o false' }).optional(),
};

const atLeastOneField = (obj: Record<string, unknown>) =>
  Object.keys(obj).some((key) => key !== "season" && obj[key] !== undefined);

// "No me interesa" no puede ir en el mismo body que una marca: sería contradictorio.
const notDismissedAndMarked = (input: {
  dismissed?: boolean;
  watched?: boolean;
  liked?: boolean;
  watchlist?: boolean;
  score?: number | null;
  review?: string | null;
}) =>
  input.dismissed !== true ||
  !(input.watched || input.liked || input.watchlist || input.score != null || input.review);

const DISMISSED_AND_MARKED = {
  error: '"No me interesa" no se puede mandar junto con La vi, Me gusta, Para ver, un puntaje o una reseña',
  path: ["dismissed"],
};

// PUT /api/calificaciones/titulo/:titleId: crea o actualiza la calificación propia de ese título (y temporada).
// season: null u omitido = el título completo; un número = esa temporada (solo series, y tiene que existir).
export const upsertRatingSchema = z
  .strictObject(
    {
      season: z
        .number({ error: "La temporada tiene que ser un número" })
        .int("La temporada tiene que ser un número entero")
        .min(0, "La temporada no puede ser negativa")
        .nullable()
        .optional(),
      ...ratingFields,
    },
    { error: unknownFieldError }
  )
  .refine(atLeastOneField, { error: "Hay que mandar al menos un dato de la calificación" })
  .refine(notDismissedAndMarked, DISMISSED_AND_MARKED);

// PATCH /api/calificaciones/:id: cualquier subconjunto, sin season (cambiar de temporada = otra calificación).
export const updateRatingSchema = z
  .strictObject(ratingFields, { error: unknownFieldError })
  .refine(atLeastOneField, { error: "Hay que mandar al menos un campo" })
  .refine(notDismissedAndMarked, DISMISSED_AND_MARKED);

const pagination = {
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
};

const seasonParam = z.coerce
  .number({ error: "season tiene que ser un número" })
  .int("season tiene que ser un número entero")
  .min(0, "season no puede ser negativa")
  .optional();

// GET /api/calificaciones: reseñas públicas, de la más reciente a la más vieja.
export const listRatingsQuerySchema = z.object({
  ...pagination,
  titleId: objectIdParam("titleId"),
  userId: z.string().trim().min(1).max(100).optional(),
  season: seasonParam,
  estado: z
    .enum(RATING_STATUSES, { error: 'estado tiene que ser "activas", "inactivas" o "todas"' })
    .optional(),
});

// GET /api/calificaciones/mias: las del usuario logueado.
export const myRatingsQuerySchema = z.object({
  ...pagination,
  titleId: objectIdParam("titleId"),
  watched: booleanParam("watched"),
  liked: booleanParam("liked"),
  watchlist: booleanParam("watchlist"),
  // Película o serie (F7, DF41): el filtro del perfil. Se resuelve contra el título de cada calificación.
  type: z.enum(TITLE_TYPES, { error: 'type tiene que ser "movie" o "series"' }).optional(),
});

// GET /api/calificaciones/titulo/:titleId/resumen?season=N (sin season = el título completo).
export const summaryQuerySchema = z.object({ season: seasonParam });

// DELETE /api/calificaciones/:id?permanente=true (solo cuenta para el admin; el dueño siempre borra físico).
export const deleteRatingQuerySchema = z.object({ permanente: booleanParam("permanente") });

export type UpsertRatingInput = z.infer<typeof upsertRatingSchema>;
export type UpdateRatingInput = z.infer<typeof updateRatingSchema>;
export type ListRatingsInput = z.infer<typeof listRatingsQuerySchema>;
export type MyRatingsInput = z.infer<typeof myRatingsQuerySchema>;
export type SummaryQuery = z.infer<typeof summaryQuerySchema>;
export type DeleteRatingQuery = z.infer<typeof deleteRatingQuerySchema>;
