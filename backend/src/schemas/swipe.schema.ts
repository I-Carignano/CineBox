// Schema de Zod del Modo deslizar (F10, DF51): los query params de GET /api/deslizar.
import { z } from "zod";
import { homeSectionQuerySchema, typeOrAll } from "./home.schema.js";

// Mismos límites que las secciones del inicio (1 a 20, 20 por defecto); "all" (o sin type) mezcla las dos.
export const swipeQuerySchema = homeSectionQuerySchema.extend({ type: typeOrAll });

export type SwipeQuery = z.infer<typeof swipeQuerySchema>;
