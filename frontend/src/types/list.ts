// Misma forma que las respuestas de /api/listas (backend: models/List.ts y services/lists.service.ts, SPEC §3e).
import type { TitleStatus, TitleType } from "../lib/titles";
import type { RatingAuthor } from "./rating";

// Datos públicos del dueño (nunca email ni rol). Todo null si el usuario se eliminó.
export type ListOwner = RatingAuthor;

interface ListBase {
  _id: string;
  ownerId: string;
  name: string;
  description?: string;
  isPublic: boolean;
  active: boolean; // false = oculta por un admin (moderación)
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
  owner: ListOwner;
  itemsCount: number; // solo los títulos activos
}

// En los listados (GET /listas y /listas/mias): sin items, con la portada.
export interface ListSummary extends ListBase {
  posters: string[]; // los primeros 4 pósters, en el orden de la lista
  contains?: boolean; // solo en /mias?contiene=: si la lista ya tiene ese título
}

export interface ListItem {
  titleId: string;
  note: string | null;
  addedAt: string;
  title: {
    _id: string;
    title: string;
    posterUrl: string | null;
    type: TitleType;
    releaseDate: string | null;
  };
}

// Detalle (GET /listas/:id) y respuesta de todas las escrituras.
export interface ListDetail extends ListBase {
  items: ListItem[]; // sin los títulos dados de baja
}

// GET /listas sin estado: la vista pública, igual para todos los roles (DF34).
export interface ListFilters {
  page: number;
  limit: number;
  search?: string;
  ownerId?: string;
}

// GET /listas con estado: la moderación del admin (/admin/listas).
export interface ModerationFilters extends ListFilters {
  estado: TitleStatus;
}

// En la moderación, una lista PRIVADA ajena llega solo con lo mínimo (DF35): ni descripción, ni pósters, ni fechas.
export type PrivateListStub = Pick<
  ListSummary,
  "_id" | "name" | "owner" | "isPublic" | "itemsCount" | "active"
>;

export type ModerationListRow = ListSummary | PrivateListStub;

// GET /listas/mias
export interface MyListsParams {
  page: number;
  limit: number;
  contiene?: string;
}

// Body de POST /listas y de PATCH /listas/:id. null en description = sin descripción.
export interface ListPayload {
  name?: string;
  description?: string | null;
  isPublic?: boolean;
  items?: { titleId: string; note?: string }[]; // solo al crear
}
