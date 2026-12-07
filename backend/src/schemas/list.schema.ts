// Schemas de Zod de listas (PLAN §1.3): el body de crear, editar, agregar un título y reordenar, y las queries
// de los listados y de la baja. Mismo estilo que títulos y calificaciones: strictObject (un campo desconocido como
// ownerId o active da 400) y sin .default() en lo que se crea o edita (los defaults viven en el modelo).
import { z } from "zod";
import { booleanParam, TITLE_STATUSES } from "./title.schema.js";

z.config(z.locales.es());

export const LIST_NAME_MAX = 80;
export const LIST_DESCRIPTION_MAX = 500;
export const ITEM_NOTE_MAX = 280;
export const LIST_ITEMS_MAX = 500;

// Mismo filtro de baja lógica que títulos (DF27): solo un admin puede pedir inactivas o todas.
export const LIST_STATUSES = TITLE_STATUSES;
export type ListStatus = (typeof LIST_STATUSES)[number];

const unknownFieldError = (issue: { code: string; keys?: string[] }) =>
  issue.code === "unrecognized_keys"
    ? `Campo no permitido: ${(issue.keys ?? []).join(", ")}`
    : undefined;

const objectId = (label: string) =>
  z
    .string({ error: `${label} es obligatorio` })
    .trim()
    .regex(/^[0-9a-fA-F]{24}$/, `${label} no es un id válido`);

const hasNoDuplicates = (ids: string[]) =>
  new Set(ids.map((id) => id.toLowerCase())).size === ids.length;

const nameSchema = z
  .string({
    error: (issue) =>
      issue.input === undefined ? "El nombre es obligatorio" : "El nombre tiene que ser texto",
  })
  .trim()
  .min(1, "El nombre es obligatorio")
  .max(LIST_NAME_MAX, `El nombre admite hasta ${LIST_NAME_MAX} caracteres`);

// "" o null = sin descripción.
const descriptionSchema = z
  .string({ error: "La descripción tiene que ser texto" })
  .trim()
  .max(LIST_DESCRIPTION_MAX, `La descripción admite hasta ${LIST_DESCRIPTION_MAX} caracteres`)
  .nullable()
  .optional();

const isPublicSchema = z.boolean({ error: '"Pública" tiene que ser true o false' }).optional();

// "" o null = sin nota.
const noteSchema = z
  .string({ error: "La nota tiene que ser texto" })
  .trim()
  .max(ITEM_NOTE_MAX, `La nota admite hasta ${ITEM_NOTE_MAX} caracteres`)
  .nullable()
  .optional();

const itemSchema = z.strictObject(
  { titleId: objectId("titleId"), note: noteSchema },
  { error: unknownFieldError },
);

// POST /api/listas: name obligatorio; items opcionales, en orden y sin títulos repetidos.
export const createListSchema = z.strictObject(
  {
    name: nameSchema,
    description: descriptionSchema,
    isPublic: isPublicSchema,
    items: z
      .array(itemSchema, { error: "items tiene que ser una lista" })
      .max(LIST_ITEMS_MAX, `Una lista admite hasta ${LIST_ITEMS_MAX} títulos`)
      .refine(
        (items) => hasNoDuplicates(items.map((item) => item.titleId)),
        "Un título no se puede repetir en la lista",
      )
      .optional(),
  },
  { error: unknownFieldError },
);

// PATCH /api/listas/:id: name, description o isPublic (los títulos tienen sus propias rutas).
export const updateListSchema = z
  .strictObject(
    { name: nameSchema.optional(), description: descriptionSchema, isPublic: isPublicSchema },
    { error: unknownFieldError },
  )
  .refine((obj) => Object.values(obj).some((value) => value !== undefined), {
    error: "Hay que mandar al menos un campo",
  });

// POST /api/listas/:id/items
export const addItemSchema = itemSchema;

// PUT /api/listas/:id/items/orden: los mismos títulos que ya tiene, en el orden nuevo.
export const reorderItemsSchema = z.strictObject(
  {
    titleIds: z
      .array(objectId("Cada titleId"), { error: "titleIds tiene que ser una lista de ids" })
      .max(LIST_ITEMS_MAX, `Una lista admite hasta ${LIST_ITEMS_MAX} títulos`)
      .refine(hasNoDuplicates, "Un título no se puede repetir en el orden"),
  },
  { error: unknownFieldError },
);

const pagination = {
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
};

// GET /api/listas: z.object (no strict), igual que los otros listados: un parámetro desconocido se ignora.
export const listListsQuerySchema = z.object({
  ...pagination,
  ownerId: z.string().trim().min(1).max(100).optional(),
  search: z.string().trim().max(LIST_NAME_MAX).optional(),
  estado: z
    .enum(LIST_STATUSES, { error: 'estado tiene que ser "activas", "inactivas" o "todas"' })
    .optional(),
});

// GET /api/listas/mias?contiene=<titleId>: para el botón "Agregar a lista" del detalle (hasta 100 por página).
export const myListsQuerySchema = z.object({
  page: pagination.page,
  limit: z.coerce.number().int().min(1).max(100).default(50),
  contiene: objectId("contiene").optional(),
});

// DELETE /api/listas/:id?permanente=true (solo cuenta para el admin; el dueño siempre borra físico).
export const deleteListQuerySchema = z.object({ permanente: booleanParam("permanente") });

export type CreateListInput = z.infer<typeof createListSchema>;
export type UpdateListInput = z.infer<typeof updateListSchema>;
export type AddItemInput = z.infer<typeof addItemSchema>;
export type ReorderItemsInput = z.infer<typeof reorderItemsSchema>;
export type ListListsInput = z.infer<typeof listListsQuerySchema>;
export type MyListsInput = z.infer<typeof myListsQuerySchema>;
export type DeleteListQuery = z.infer<typeof deleteListQuerySchema>;
