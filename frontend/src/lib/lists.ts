// Constantes y helpers de listas (F5). Los topes son los mismos que valida el backend (SPEC §3e).
import { plural } from "./ratings";

export const LIST_NAME_MAX = 80;
export const LIST_DESCRIPTION_MAX = 500;

// "1 título" / "12 títulos"
export const itemsLabel = (count: number): string => plural(count, "título", "títulos");

// Link a una lista (se usa en cards, tablas y redirecciones).
export const listPath = (id: string): string => `/listas/${id}`;
