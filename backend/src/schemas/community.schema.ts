// Schemas de Zod de la Comunidad (DF72): la query y los params de /api/comunidad. Solo lectura, así que no hay body.
// z.object (no strict), como los otros listados: un parámetro desconocido se ignora.
import { z } from "zod";
import { TITLE_TYPES } from "./title.schema.js";

export const COMMUNITY_CRITICS_MAX = 20; // top de críticos: hasta 20 (10 por defecto)
export const COMMUNITY_PAGE_MAX = 50;

const pagination = {
  page: z.coerce
    .number({ error: "page tiene que ser un número" })
    .int("page tiene que ser un número entero")
    .min(1, "page tiene que ser al menos 1")
    .default(1),
  limit: z.coerce
    .number({ error: "limit tiene que ser un número" })
    .int("limit tiene que ser un número entero")
    .min(1, "limit tiene que ser al menos 1")
    .max(COMMUNITY_PAGE_MAX, `limit admite hasta ${COMMUNITY_PAGE_MAX}`)
    .default(12),
};

// GET /api/comunidad/resenas
export const communityReviewsQuerySchema = z.object({
  ...pagination,
  type: z.enum(TITLE_TYPES, { error: 'type tiene que ser "movie" o "series"' }).optional(),
});

// GET /api/comunidad/listas
export const communityListsQuerySchema = z.object({ ...pagination });

// GET /api/comunidad/criticos
export const communityCriticsQuerySchema = z.object({
  limit: z.coerce
    .number({ error: "limit tiene que ser un número" })
    .int("limit tiene que ser un número entero")
    .min(1, "limit tiene que ser al menos 1")
    .max(COMMUNITY_CRITICS_MAX, `limit admite hasta ${COMMUNITY_CRITICS_MAX}`)
    .default(10),
});

// GET /api/comunidad/usuarios/:id. Los ids de Better Auth son ObjectId o texto sin espacios ni símbolos raros: un id
// que no es de ese estilo no puede existir (400); uno bien formado que no existe da 404.
export const communityUserParamsSchema = z.object({
  id: z
    .string({ error: "El id es obligatorio" })
    .trim()
    .regex(/^[A-Za-z0-9_-]{1,64}$/, "El id no es válido"),
});

export type CommunityReviewsQuery = z.infer<typeof communityReviewsQuerySchema>;
export type CommunityListsQuery = z.infer<typeof communityListsQuerySchema>;
export type CommunityCriticsQuery = z.infer<typeof communityCriticsQuerySchema>;
export type CommunityUserParams = z.infer<typeof communityUserParamsSchema>;
