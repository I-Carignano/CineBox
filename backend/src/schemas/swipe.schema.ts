// Schema de Zod del Modo deslizar (F10, DF51 y DF53): los query params de GET /api/deslizar.
import { z } from "zod";
import { homeSectionQuerySchema, typeOrAll } from "./home.schema.js";

export const SWIPE_EXCLUDE_MAX = 200;

const OBJECT_ID = /^[0-9a-fA-F]{24}$/;

// "id1,id2,id3": los títulos que no tienen que volver (las tarjetas que ya se pasaron). Vacío = ninguno.
// Lo usa también "¿Qué veo hoy?" (DF54).
export const excludeIds = z
  .string({ error: "exclude tiene que ser una lista de ids separados por coma" })
  .transform((value) =>
    value
      .split(",")
      .map((id) => id.trim())
      .filter(Boolean),
  )
  .pipe(
    z
      .array(z.string().regex(OBJECT_ID, "exclude tiene un id que no es válido"))
      .max(SWIPE_EXCLUDE_MAX, `exclude admite hasta ${SWIPE_EXCLUDE_MAX} ids`),
  );

// Mismos límites que las secciones del inicio (1 a 20, 20 por defecto); "all" (o sin type) mezcla las dos.
export const swipeQuerySchema = homeSectionQuerySchema.extend({
  type: typeOrAll,
  exclude: excludeIds.optional(),
});

export type SwipeQuery = z.infer<typeof swipeQuerySchema>;
