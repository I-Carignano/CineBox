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
  issue.code === "unrecognized_keys"
    ? `Campo no permitido: ${(issue.keys ?? []).join(", ")}`
    : undefined;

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
  .refine(
    (value) => value <= new Date().toISOString().slice(0, 10),
    "La fecha en que la viste no puede ser futura",
  )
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
};

// season y titleId son la clave de la calificación, no un dato: solos no alcanzan para crear o actualizar.
const atLeastOneField = (obj: Record<string, unknown>) =>
  Object.keys(obj).some((key) => key !== "season" && key !== "titleId" && obj[key] !== undefined);

// season: null u omitido = el título completo; un número = esa temporada (solo series, y tiene que existir).
const seasonSchema = z
  .number({ error: "La temporada tiene que ser un número" })
  .int("La temporada tiene que ser un número entero")
  .min(0, "La temporada no puede ser negativa")
  .nullable()
  .optional();

// Id de un título en el body (POST y PATCH).
const titleIdSchema = z
  .string({
    error: (issue) =>
      issue.input === undefined ? "titleId es obligatorio" : "titleId tiene que ser texto",
  })
  .trim()
  .regex(/^[0-9a-fA-F]{24}$/, "titleId no es un id válido");

// PUT /api/calificaciones/titulo/:titleId: crea o actualiza la calificación propia de ese título (y temporada).
export const upsertRatingSchema = z
  .strictObject({ season: seasonSchema, ...ratingFields }, { error: unknownFieldError })
  .refine(atLeastOneField, { error: "Hay que mandar al menos un dato de la calificación" });

// POST /api/calificaciones (DF59): crea la calificación propia. Lo mismo que el upsert, pero el título va en el body
// (la ruta REST estándar de crear) y si ya existe la de ese título y temporada responde 409 en vez de actualizarla.
export const createRatingSchema = z
  .strictObject(
    {
      titleId: titleIdSchema,
      season: seasonSchema,
      ...ratingFields,
    },
    { error: unknownFieldError },
  )
  .refine(atLeastOneField, { error: "Hay que mandar al menos un dato de la calificación" });

// PATCH /api/calificaciones/:id: cualquier subconjunto. DF61: también se puede mover la calificación a otro título
// (titleId) y/u otra temporada (season; null = el título completo). Si cambia el título y no viene season, pasa al
// título completo (la temporada de un título no vale en otro). El controller valida que exista, que la temporada
// sea coherente y que no choque con otra del mismo dueño (409).
export const updateRatingSchema = z
  .strictObject(
    { titleId: titleIdSchema.optional(), season: seasonSchema, ...ratingFields },
    { error: unknownFieldError },
  )
  .refine((obj) => Object.values(obj).some((value) => value !== undefined), {
    error: "Hay que mandar al menos un campo",
  });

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
export type CreateRatingInput = z.infer<typeof createRatingSchema>;
export type UpdateRatingInput = z.infer<typeof updateRatingSchema>;
export type ListRatingsInput = z.infer<typeof listRatingsQuerySchema>;
export type MyRatingsInput = z.infer<typeof myRatingsQuerySchema>;
export type SummaryQuery = z.infer<typeof summaryQuerySchema>;
export type DeleteRatingQuery = z.infer<typeof deleteRatingQuerySchema>;
