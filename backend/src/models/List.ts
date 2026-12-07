// Modelo Mongoose de la entidad List (PLAN §1.3): listas de títulos que arma cada usuario ("Clásicos de terror",
// "Para ver en vacaciones"). Se expone como /api/listas. Públicas (las ve cualquiera) o privadas (solo el dueño
// y el admin). El orden de `items` es el orden de la lista y un título no se repite.
import { Schema, model, Document, Model, Types } from "mongoose";
import {
  ITEM_NOTE_MAX,
  LIST_DESCRIPTION_MAX,
  LIST_ITEMS_MAX,
  LIST_NAME_MAX,
} from "../schemas/list.schema.js";

export interface IListItem {
  titleId: Types.ObjectId; // → Title
  note?: string; // comentario del dueño sobre ese título en la lista
  addedAt: Date;
}

export interface IList {
  ownerId: string; // id del usuario de Better Auth (lo pone el server, nunca viene en el body)
  name: string;
  description?: string;
  isPublic: boolean;
  items: IListItem[];
  // Baja lógica (DF10): el admin oculta una lista ajena (moderación) y la puede restaurar.
  active: boolean;
  deletedAt: Date | null;
}

export interface IListDocument extends IList, Document {
  _id: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

// Sin _id propio: el item se identifica por su titleId (no se repite dentro de la lista).
const listItemSchema = new Schema<IListItem>(
  {
    titleId: { type: Schema.Types.ObjectId, ref: "Title", required: true },
    note: { type: String, trim: true, maxlength: ITEM_NOTE_MAX },
    addedAt: { type: Date, default: Date.now },
  },
  { _id: false },
);

const listSchema = new Schema<IListDocument>(
  {
    ownerId: { type: String, required: true, index: true },
    name: { type: String, required: true, trim: true, minlength: 1, maxlength: LIST_NAME_MAX },
    description: { type: String, trim: true, maxlength: LIST_DESCRIPTION_MAX },
    isPublic: { type: Boolean, default: true },
    items: {
      type: [listItemSchema],
      default: [],
      // Respaldo de las reglas de Zod y del service: tope de títulos y sin repetidos.
      validate: [
        {
          validator: (items: IListItem[]) => items.length <= LIST_ITEMS_MAX,
          message: `Hasta ${LIST_ITEMS_MAX} títulos por lista`,
        },
        {
          validator: (items: IListItem[]) =>
            new Set(items.map((item) => String(item.titleId))).size === items.length,
          message: "Un título no se puede repetir en la lista",
        },
      ],
    },
    active: { type: Boolean, default: true, index: true },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true, versionKey: false },
);

// Listas públicas recientes (GET /api/listas) y las que contienen un título (baja física de un título).
listSchema.index({ isPublic: 1, active: 1, updatedAt: -1 });
listSchema.index({ "items.titleId": 1 });

const List: Model<IListDocument> = model<IListDocument>("List", listSchema);

export default List;
