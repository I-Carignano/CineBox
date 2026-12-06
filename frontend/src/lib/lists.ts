// Constantes y helpers de listas (F5). Los topes son los mismos que valida el backend (SPEC §3e).
import type { ListSummary, ModerationListRow } from "../types/list";
import { plural } from "./ratings";

export const LIST_NAME_MAX = 80;
export const LIST_DESCRIPTION_MAX = 500;
export const ITEM_NOTE_MAX = 280;

// "1 título" / "12 títulos"
export const itemsLabel = (count: number): string => plural(count, "título", "títulos");

// Link a una lista (se usa en cards, tablas y redirecciones).
export const listPath = (id: string): string => `/listas/${id}`;

// En /admin/listas: ¿llegó con todos los datos? Una privada ajena llega solo con lo mínimo, sin ownerId (DF35).
export const hasFullData = (list: ModerationListRow): list is ListSummary => "ownerId" in list;

// Las que trae "Agregar a lista": alcanza para cualquier uso normal; si alguien tiene más, el resto se ve en su perfil.
export const PICKER_MAX_LISTS = 100;
