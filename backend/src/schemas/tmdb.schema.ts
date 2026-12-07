// Schemas de Zod de los endpoints de TMDB (F3): búsqueda, alta bajo demanda por tmdbId e import de populares.
import { z } from "zod";
import { TITLE_TYPES } from "./title.schema.js";

z.config(z.locales.es());

// Tope de títulos por tipo en POST /api/tmdb/importar (el import grande se corre con el script).
export const IMPORT_MAX_PER_REQUEST = 200;

// GET /api/tmdb/buscar?q=&type=&page=. No estricto: un parámetro desconocido se ignora, como en los listados.
export const searchTmdbQuerySchema = z.object({
  q: z
    .string({ error: "Falta el texto a buscar (q)" })
    .trim()
    .min(1, "Falta el texto a buscar (q)")
    .max(100, "La búsqueda admite hasta 100 caracteres"),
  type: z
    .enum([...TITLE_TYPES, "all"], { error: 'type tiene que ser "movie", "series" o "all"' })
    .default("all"),
  // TMDB no devuelve más allá de la página 500.
  page: z.coerce
    .number({ error: "page tiene que ser un número" })
    .int("page tiene que ser entero")
    .min(1, "page mínima: 1")
    .max(500, "page máxima: 500")
    .default(1),
});

// GET /api/titulos/tmdb/:type/:tmdbId
export const tmdbTitleParamsSchema = z.object({
  type: z.enum(TITLE_TYPES, { error: 'type tiene que ser "movie" o "series"' }),
  tmdbId: z.coerce
    .number({ error: "El id externo tiene que ser un número" })
    .int("El id externo tiene que ser entero")
    .positive("El id externo tiene que ser positivo"),
});

const importCount = (label: string) =>
  z
    .number({ error: `${label} tiene que ser un número` })
    .int(`${label} tiene que ser entero`)
    .min(0, `${label} no puede ser negativo`)
    .max(IMPORT_MAX_PER_REQUEST, `Se admiten hasta ${IMPORT_MAX_PER_REQUEST} ${label} por pedido`)
    .optional();

// POST /api/tmdb/importar { movies, series }: estricto y al menos uno mayor que 0.
export const importTmdbSchema = z
  .strictObject(
    { movies: importCount("películas"), series: importCount("series") },
    {
      error: (issue) =>
        issue.code === "unrecognized_keys"
          ? `Campo no permitido: ${(issue.keys ?? []).join(", ")}`
          : undefined,
    },
  )
  .refine((body) => (body.movies ?? 0) + (body.series ?? 0) > 0, {
    error: "Indicá cuántas películas (movies) o series (series) importar",
  });

export type SearchTmdbQuery = z.infer<typeof searchTmdbQuerySchema>;
export type ImportTmdbInput = z.infer<typeof importTmdbSchema>;
