// Los filtros de Descubrir viven en la URL (DF57): se comparten, sobreviven al F5 y "atrás" los recupera. Cada
// cambio suma una entrada al historial; cualquier filtro vuelve a la página 1, solo cambiar la página la conserva.
// La lectura, el saneado y la escritura están en lib/discover.ts.
import { useLocation, useNavigate } from "react-router";
import { hasActiveFilters, parseDiscoverFilters, toDiscoverSearch } from "../lib/discover";
import type { DiscoverFilters } from "../types/title";

export const useDiscoverFilters = () => {
  const { search, pathname } = useLocation();
  const navigate = useNavigate();
  const filters = parseDiscoverFilters(new URLSearchParams(search));

  // Se navega con el query string armado a mano (y no con setSearchParams) para que ?genre=accion,comedia
  // conserve la coma. `replace` es para corregir la URL sin sumar una entrada (ej.: una página que ya no existe).
  const go = (next: DiscoverFilters, replace = false) =>
    navigate({ pathname, search: toDiscoverSearch(next) }, { replace });

  const setFilters = (changes: Partial<DiscoverFilters>) => go({ ...filters, page: 1, ...changes });
  const setPage = (page: number, replace = false) => go({ ...filters, page }, replace);
  // Limpiar deja la pestaña (el tipo) y el orden como estaban.
  const clearFilters = () => go({ type: filters.type, sort: filters.sort, genre: [], page: 1 });

  return { filters, setFilters, setPage, clearFilters, hasFilters: hasActiveFilters(filters) };
};
