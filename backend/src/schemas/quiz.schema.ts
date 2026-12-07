// Schema de Zod de "¿Qué veo hoy?" (F10, DF54): las 3 respuestas, en la query de GET /api/que-veo-hoy.
import { z } from "zod";
import { excludeIds } from "./swipe.schema.js";
import { TITLE_TYPES } from "./title.schema.js";

export const QUIZ_MOODS = ["reir", "emocionarme", "accion", "intriga", "otro_mundo"] as const;
export type QuizMood = (typeof QUIZ_MOODS)[number];

export const QUIZ_TIMES = ["corto", "normal", "largo"] as const;
export type QuizTime = (typeof QUIZ_TIMES)[number];

const oneOf = (name: string, values: readonly string[]) =>
  `${name} tiene que ser uno de: ${values.join(", ")}`;

// Las tres son obligatorias. z.object (no strict): un parámetro desconocido se ignora, como en los otros GET.
export const quizQuerySchema = z.object({
  type: z.enum(TITLE_TYPES, { error: oneOf("type", TITLE_TYPES) }),
  mood: z.enum(QUIZ_MOODS, { error: oneOf("mood", QUIZ_MOODS) }),
  time: z.enum(QUIZ_TIMES, { error: oneOf("time", QUIZ_TIMES) }),
  exclude: excludeIds.optional(),
});

export type QuizQuery = z.infer<typeof quizQuerySchema>;
