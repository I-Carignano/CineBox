// Schemas de Zod de la home (F9, DF45 a DF47): los query params de /api/inicio.
import { z } from "zod";
import { TITLE_TYPES } from "./title.schema.js";

export const HOME_SECTION_MAX = 20;
export const HOME_RELEASES_MAX = 10;
const HOME_RELEASES_DEFAULT = 6; // las tarjetas del carrusel

const limitUpTo = (max: number) =>
  z.coerce
    .number({ error: "limit tiene que ser un número" })
    .int("limit tiene que ser un número entero")
    .min(1, "limit tiene que ser al menos 1")
    .max(max, `limit admite hasta ${max}`);

export const typeOrAll = z
  .enum(["all", ...TITLE_TYPES], { error: 'type tiene que ser "all", "movie" o "series"' })
  .default("all");

// z.object (no strict), como el listado de títulos: un parámetro desconocido se ignora.
export const homeSectionQuerySchema = z.object({
  type: z.enum(TITLE_TYPES, { error: 'type tiene que ser "movie" o "series"' }).optional(),
  limit: limitUpTo(HOME_SECTION_MAX).default(HOME_SECTION_MAX),
});

export type HomeSectionQuery = z.infer<typeof homeSectionQuerySchema>;

// Tendencias de TMDB (DF46, DF48): window y "all" explícito, como en TMDB. El inicio pide window=week.
export const tmdbTrendingQuerySchema = homeSectionQuerySchema.extend({
  window: z.enum(["day", "week"], { error: 'window tiene que ser "day" o "week"' }).default("day"),
  type: typeOrAll,
});

export type TmdbTrendingQuery = z.infer<typeof tmdbTrendingQuerySchema>;

// Estrenos del carrusel (DF47): 6 por defecto; "all" (también sin el parámetro) intercala películas y series.
export const releasesQuerySchema = z.object({
  type: typeOrAll,
  limit: limitUpTo(HOME_RELEASES_MAX).default(HOME_RELEASES_DEFAULT),
});

export type ReleasesQuery = z.infer<typeof releasesQuerySchema>;
