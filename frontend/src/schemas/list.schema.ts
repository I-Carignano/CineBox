// Schemas del formulario de listas (crear y editar). Espejan las reglas de backend/src/schemas/list.schema.ts.
// La visibilidad es un par de radios ("public" / "private"): se pasa a isPublic al armar el body.
import { z } from "zod";
import { LIST_DESCRIPTION_MAX, LIST_NAME_MAX } from "../lib/lists";
import type { ListDetail, ListPayload, ListSummary } from "../types/list";

export const VISIBILITIES = ["public", "private"] as const;
export type Visibility = (typeof VISIBILITIES)[number];

const nameSchema = z
  .string()
  .trim()
  .min(1, "El nombre es obligatorio")
  .max(LIST_NAME_MAX, `El nombre admite hasta ${LIST_NAME_MAX} caracteres`);

const visibilitySchema = z.enum(VISIBILITIES, { error: "Elegí si es pública o privada" });

// Modal completo: nombre, descripción y visibilidad.
export const listFormSchema = z.object({
  name: nameSchema,
  description: z
    .string()
    .trim()
    .max(LIST_DESCRIPTION_MAX, `La descripción admite hasta ${LIST_DESCRIPTION_MAX} caracteres`),
  visibility: visibilitySchema,
});

// "+ Nueva lista" dentro del modal "Agregar a lista": solo nombre y visibilidad.
export const quickListSchema = z.object({ name: nameSchema, visibility: visibilitySchema });

export type ListFormValues = z.infer<typeof listFormSchema>;
export type QuickListValues = z.infer<typeof quickListSchema>;

export const emptyList: ListFormValues = { name: "", description: "", visibility: "public" };

// Desde el detalle o desde una card de /listas: las dos traen nombre, descripción y visibilidad.
export const toListFormValues = (list: ListDetail | ListSummary): ListFormValues => ({
  name: list.name,
  description: list.description ?? "",
  visibility: list.isPublic ? "public" : "private",
});

// Descripción vacía = null (en una edición, la borra). Sin visibilidad (`withVisibility: false`) no se manda isPublic:
// el admin que edita una lista ajena no cambia si es pública o privada (DF60: eso lo decide su dueño).
export const toListPayload = (values: ListFormValues, withVisibility = true): ListPayload => ({
  name: values.name,
  description: values.description || null,
  ...(withVisibility ? { isPublic: values.visibility === "public" } : {}),
});
