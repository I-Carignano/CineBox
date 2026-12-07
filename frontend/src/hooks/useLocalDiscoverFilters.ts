// Los mismos filtros de Descubrir (DF57), pero en el estado del componente y NO en la URL (selector de títulos, DF62):
// abrir el selector no ensucia la dirección ni suma entradas al historial. Devuelve lo mismo que useDiscoverFilters
// (filters, setFilters, setPage, clearFilters, hasFilters), así los filtros (DiscoverFilters) y la paginación se
// reutilizan tal cual. Cualquier filtro vuelve a la página 1; solo cambiar la página la conserva.
import { useState } from "react";
import { DEFAULT_DISCOVER_SORT, hasActiveFilters } from "../lib/discover";
import type { DiscoverFilters } from "../types/title";

const INITIAL: DiscoverFilters = { genre: [], sort: DEFAULT_DISCOVER_SORT, page: 1 };

export const useLocalDiscoverFilters = () => {
  const [filters, setFilters_] = useState<DiscoverFilters>(INITIAL);

  // Con la forma de función: el debounce del buscador y un filtro tocado a la vez no se pisan.
  const setFilters = (changes: Partial<DiscoverFilters>) =>
    setFilters_((prev) => ({ ...prev, page: 1, ...changes }));
  const setPage = (page: number) => setFilters_((prev) => ({ ...prev, page }));
  // Limpiar deja la pestaña (el tipo) y el orden como estaban.
  const clearFilters = () =>
    setFilters_((prev) => ({ type: prev.type, sort: prev.sort, genre: [], page: 1 }));

  return { filters, setFilters, setPage, clearFilters, hasFilters: hasActiveFilters(filters) };
};
