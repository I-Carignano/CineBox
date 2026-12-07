// Los filtros de los listados de títulos viven en la URL (?type=series&genre=drama&page=2): se pueden compartir
// y sobreviven al F5. parseFilters sanea lo que venga en la URL (?page=abc, un género inventado) para no
// mandarle basura al backend.
// mode "catalog": catálogo público (tipo, género, orden). mode "admin": panel (búsqueda, tipo, género y ?estado=).
import { useSearchParams } from "react-router";
import { GENRES, SORT_FIELDS, TITLE_STATUSES, TITLE_TYPES } from "../lib/titles";
import type { TitleFilters } from "../types/title";

export type FiltersMode = "catalog" | "admin";

// Catálogo: 24 pósters (4 filas de 6 en desktop). Panel: 20 filas de tabla.
const LIMITS: Record<FiltersMode, number> = { catalog: 24, admin: 20 };
const DEFAULT_SORT_BY = "createdAt";
const DEFAULT_SORT_ORDER = "desc";

export const parseFilters = (params: URLSearchParams, mode: FiltersMode): TitleFilters => {
  const page = Number(params.get("page"));
  const search = params.get("search")?.trim().slice(0, 100);
  const status = TITLE_STATUSES.find((value) => value === params.get("estado"));
  const isAdmin = mode === "admin";

  return {
    page: Number.isInteger(page) && page >= 1 ? page : 1,
    limit: LIMITS[mode],
    type: TITLE_TYPES.find((type) => type === params.get("type")),
    genre: GENRES.find((genre) => genre === params.get("genre")),
    // La búsqueda del catálogo vive en /buscar; en el panel es un filtro más.
    search: isAdmin ? search || undefined : undefined,
    sortBy: SORT_FIELDS.find((field) => field === params.get("sortBy")) ?? DEFAULT_SORT_BY,
    sortOrder: params.get("sortOrder") === "asc" ? "asc" : DEFAULT_SORT_ORDER,
    // Solo el panel lee ?estado=: un admin que navega el catálogo ve lo mismo que cualquier visitante.
    // "activas" es el default del backend: no hace falta mandarlo ni escribirlo en la URL.
    estado: isAdmin && status !== "activas" ? status : undefined,
  };
};

// Solo se escriben en la URL los valores que NO son los de por defecto: queda corta y legible.
const toSearchParams = (filters: TitleFilters): URLSearchParams => {
  const params = new URLSearchParams();
  if (filters.search) params.set("search", filters.search);
  if (filters.type) params.set("type", filters.type);
  if (filters.genre) params.set("genre", filters.genre);
  if (filters.sortBy !== DEFAULT_SORT_BY) params.set("sortBy", filters.sortBy);
  if (filters.sortOrder !== DEFAULT_SORT_ORDER) params.set("sortOrder", filters.sortOrder);
  if (filters.estado) params.set("estado", filters.estado);
  if (filters.page > 1) params.set("page", String(filters.page));
  return params;
};

export const useTitleFilters = (mode: FiltersMode) => {
  const [searchParams, setSearchParams] = useSearchParams();
  const filters = parseFilters(searchParams, mode);

  // Cualquier cambio de filtro vuelve a la página 1; solo cambiar la página la conserva.
  const setFilters = (changes: Partial<TitleFilters>) =>
    setSearchParams(toSearchParams({ ...filters, page: 1, ...changes }));

  // Limpiar no cambia ni el tipo (es una pestaña) ni el estado del panel.
  const clearFilters = () =>
    setSearchParams(
      toSearchParams({
        ...parseFilters(new URLSearchParams(), mode),
        type: filters.type,
        estado: filters.estado,
      }),
    );

  const hasActiveFilters = !!filters.search || !!filters.genre;

  return { filters, setFilters, clearFilters, hasActiveFilters };
};
