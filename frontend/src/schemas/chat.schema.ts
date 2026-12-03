// Schema del cuadro de mensaje del asistente (F8). Espeja el largo de backend/src/schemas/agent.schema.ts.
import { z } from "zod";
import { CHAT_MESSAGE_MAX } from "../lib/agent";

export const chatFormSchema = z.object({
  message: z
    .string()
    .trim()
    .min(1, "Escribí un mensaje")
    .max(CHAT_MESSAGE_MAX, `Cada mensaje admite hasta ${CHAT_MESSAGE_MAX} caracteres`),
});

export type ChatFormValues = z.infer<typeof chatFormSchema>;
