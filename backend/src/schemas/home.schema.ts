// Schemas de Zod de la home (F9, DF45 y DF46): los query params de /api/inicio.
import { z } from "zod";
import { TITLE_TYPES } from "./title.schema.js";

export const HOME_SECTION_MAX = 20;

// z.object (no strict), como el listado de títulos: un parámetro desconocido se ignora.
export const homeSectionQuerySchema = z.object({
  type: z.enum(TITLE_TYPES, { error: 'type tiene que ser "movie" o "series"' }).optional(),
  limit: z.coerce
    .number({ error: "limit tiene que ser un número" })
    .int("limit tiene que ser un número entero")
    .min(1, "limit tiene que ser al menos 1")
    .max(HOME_SECTION_MAX, `limit admite hasta ${HOME_SECTION_MAX}`)
    .default(HOME_SECTION_MAX),
});

export type HomeSectionQuery = z.infer<typeof homeSectionQuerySchema>;

// Tendencias de TMDB (DF46): el selector "Hoy" / "Esta semana" y "all" explícito, como en TMDB.
export const tmdbTrendingQuerySchema = homeSectionQuerySchema.extend({
  window: z.enum(["day", "week"], { error: 'window tiene que ser "day" o "week"' }).default("day"),
  type: z.enum(["all", ...TITLE_TYPES], { error: 'type tiene que ser "all", "movie" o "series"' }).default("all"),
});

export type TmdbTrendingQuery = z.infer<typeof tmdbTrendingQuerySchema>;
