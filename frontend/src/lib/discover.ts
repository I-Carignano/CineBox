// Lógica de Descubrir (F10, DF57) sin React: leer y escribir los filtros de la URL, armar el pedido al backend y
// los cálculos chicos de la pantalla (cuántos filtros hay, qué plataformas se ven, el rango "Mostrando X–Y de Z").
// La URL es la única fuente de verdad: ?type=&genre=&yearFrom=&yearTo=&provider=&sort=&page=. Solo se escribe lo que
// no es el valor por defecto.
import { DISCOVER_SORTS, GENRES, TITLE_TYPES, type Genre } from "./titles";
import type { DiscoverFilters, DiscoverQuery, TitleFilterOptions } from "../types/title";

// 24 pósters: 4 filas de 6 en escritorio, 6 de 4 en tablet, 12 de 2 en celular. Es el default del backend (DF56).
export const DISCOVER_LIMIT = 24;
export const DEFAULT_DISCOVER_SORT = "popular";
const YEAR_MIN = 1888;
const YEAR_MAX = 2100;

const parseYear = (value: string | null): number | undefined => {
  const year = Number(value);
  return value && Number.isInteger(year) && year >= YEAR_MIN && year <= YEAR_MAX ? year : undefined;
};

// Sanea lo que venga en la URL (?page=abc, un género inventado, años al revés): nada de eso llega al backend.
export const parseDiscoverFilters = (params: URLSearchParams): DiscoverFilters => {
  const page = Number(params.get("page"));
  const picked = new Set((params.get("genre") ?? "").split(",").map((value) => value.trim()));
  const yearFrom = parseYear(params.get("yearFrom"));
  let yearTo = parseYear(params.get("yearTo"));
  // Años al revés: el backend contestaría 400. Se descarta el "hasta".
  if (yearFrom !== undefined && yearTo !== undefined && yearFrom > yearTo) yearTo = undefined;

  return {
    type: TITLE_TYPES.find((type) => type === params.get("type")),
    // En el orden de la lista (no en el que vino): la URL de una misma selección es siempre la misma.
    genre: GENRES.filter((genre) => picked.has(genre)),
    yearFrom,
    yearTo,
    provider: params.get("provider")?.trim().slice(0, 100) || undefined,
    sort: DISCOVER_SORTS.find((sort) => sort === params.get("sort")) ?? DEFAULT_DISCOVER_SORT,
    page: Number.isInteger(page) && page >= 1 ? page : 1,
  };
};

// Escribe los filtros como query string. Las comas de ?genre= van sin codificar (accion,comedia): se lee mejor.
export const toDiscoverSearch = (filters: DiscoverFilters): string => {
  const params = new URLSearchParams();
  if (filters.type) params.set("type", filters.type);
  if (filters.genre.length > 0) params.set("genre", filters.genre.join(","));
  if (filters.yearFrom !== undefined) params.set("yearFrom", String(filters.yearFrom));
  if (filters.yearTo !== undefined) params.set("yearTo", String(filters.yearTo));
  if (filters.provider) params.set("provider", filters.provider);
  if (filters.sort !== DEFAULT_DISCOVER_SORT) params.set("sort", filters.sort);
  if (filters.page > 1) params.set("page", String(filters.page));
  const search = params.toString().replaceAll("%2C", ",");
  return search ? `?${search}` : "";
};

// Qué se le pide a GET /api/titulos. "Recientes" ordena por estreno y el backend pone primero lo que todavía no se
// estrenó: se limita el "hasta" al año en curso para que no abra con películas del año que viene (DF57).
export const toDiscoverQuery = (filters: DiscoverFilters, currentYear: number): DiscoverQuery => ({
  type: filters.type,
  genre: filters.genre.length > 0 ? filters.genre.join(",") : undefined,
  yearFrom: filters.yearFrom,
  yearTo:
    filters.sort === "recientes" ? Math.min(filters.yearTo ?? currentYear, currentYear) : filters.yearTo,
  provider: filters.provider,
  sort: filters.sort,
  page: filters.page,
  limit: DISCOVER_LIMIT,
});

// Cuántos filtros hay puestos, para el "Filtros (n)" del celular. El tipo es una pestaña y el orden no filtra: no
// cuentan. Los dos años cuentan como uno solo (es un rango); cada género, uno.
export const countActiveFilters = (filters: DiscoverFilters): number =>
  filters.genre.length +
  (filters.yearFrom !== undefined || filters.yearTo !== undefined ? 1 : 0) +
  (filters.provider ? 1 : 0);

// "Limpiar filtros" deja el tipo (la pestaña) y el orden como estaban.
export const hasActiveFilters = (filters: DiscoverFilters): boolean => countActiveFilters(filters) > 0;

// Las plataformas con "Channel" en el nombre ("Paramount+ Amazon Channel") son variantes de otra que ya está: no se
// ofrecen para elegir.
export const visibleProviders = (providers: TitleFilterOptions["providers"]): TitleFilterOptions["providers"] =>
  providers.filter((item) => !/channel/i.test(item.provider));

// Géneros para elegir según la pestaña. En "Todo" se suman los de películas y series (el backend ya los cuenta por
// tipo). Sale en el orden de la lista de géneros de la app.
export const genresForType = (options: TitleFilterOptions, type: DiscoverFilters["type"]): Genre[] => {
  const counts = new Map<Genre, number>();
  for (const key of type ? [type] : TITLE_TYPES) {
    for (const { genre, count } of options.genres[key]) counts.set(genre, (counts.get(genre) ?? 0) + count);
  }
  return GENRES.filter((genre) => counts.has(genre));
};

// Los años, del más nuevo al más viejo, para los dos selectores.
export const yearRange = (options: TitleFilterOptions, currentYear: number): number[] => {
  const { min, max } = options.years;
  if (min === null || max === null) return [];
  const years: number[] = [];
  for (let year = Math.max(max, currentYear); year >= min; year -= 1) years.push(year);
  return years;
};

// Los números de la paginación: siempre la primera, la última y la de alrededor de la actual; en el medio, "…".
// Ej.: 1 … 4 5 6 … 20. Con pocas páginas salen todas.
export type PageItem = number | "gap-start" | "gap-end";
export const pageItems = (page: number, totalPages: number): PageItem[] => {
  if (totalPages <= 7) return Array.from({ length: totalPages }, (_, index) => index + 1);
  const from = Math.max(2, Math.min(page - 1, totalPages - 4));
  const to = Math.min(totalPages - 1, Math.max(page + 1, 5));
  const items: PageItem[] = [1];
  if (from > 2) items.push("gap-start");
  for (let value = from; value <= to; value += 1) items.push(value);
  if (to < totalPages - 1) items.push("gap-end");
  items.push(totalPages);
  return items;
};
