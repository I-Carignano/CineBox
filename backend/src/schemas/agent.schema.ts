// Schema de Zod del chat del asistente (F8, DF43). El historial lo manda el front en cada pedido (no se guarda):
// solo mensajes del usuario y del asistente (un "system" daría 400) y el último tiene que ser del usuario.
import { isValidObjectId } from "mongoose";
import { z } from "zod";

z.config(z.locales.es());

export const MESSAGE_MAX = 2000;
export const MESSAGES_MAX = 20;
// La respuesta del asistente vuelve como historial: no puede ser más larga que un mensaje.
export const REPLY_MAX = MESSAGE_MAX;
// Las respuestas del asistente vuelven con los ids de las tarjetas que mostraron (DF68): así el backend, que no guarda
// la charla, sabe qué ya recomendó y no lo repite. Solo se usan para excluir.
export const TITLE_IDS_MAX = 10;

const unknownFieldError = (issue: { code: string; keys?: string[] }) =>
  issue.code === "unrecognized_keys"
    ? `Campo no permitido: ${(issue.keys ?? []).join(", ")}`
    : undefined;

const messageSchema = z.strictObject(
  {
    role: z.enum(["user", "assistant"], { error: 'role tiene que ser "user" o "assistant"' }),
    content: z
      .string({ error: "El mensaje tiene que ser texto" })
      .trim()
      .min(1, "El mensaje no puede estar vacío")
      .max(MESSAGE_MAX, `Cada mensaje admite hasta ${MESSAGE_MAX} caracteres`),
    titleIds: z
      .array(z.string().refine(isValidObjectId, "Id de título inválido"))
      .max(TITLE_IDS_MAX, `Hasta ${TITLE_IDS_MAX} títulos por mensaje`)
      .optional(),
  },
  { error: unknownFieldError },
);

export const chatSchema = z
  .strictObject(
    {
      messages: z
        .array(messageSchema, { error: "messages tiene que ser una lista" })
        .min(1, "Hay que mandar al menos un mensaje")
        .max(MESSAGES_MAX, `Se admiten hasta ${MESSAGES_MAX} mensajes`),
    },
    { error: unknownFieldError },
  )
  // Con la lista vacía ya avisa el min(1).
  .refine(({ messages }) => messages.length === 0 || messages.at(-1)?.role === "user", {
    error: "El último mensaje tiene que ser del usuario",
    path: ["messages"],
  });

export type ChatInput = z.infer<typeof chatSchema>;
