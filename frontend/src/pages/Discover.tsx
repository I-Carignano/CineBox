// Page: ruta pública "/descubrir" (F10, DF57): el catálogo con filtros. Pestañas Todo / Películas / Series, géneros
// (varios), plataforma, años y orden, y la grilla con paginación numerada que pide cada página al backend (limit 24).
// Todo el estado vive en la URL (?type=&genre=&yearFrom=&yearTo=&provider=&sort=&page=): se comparte y "atrás" funciona.
// En escritorio los filtros están a la vista; en celular van en una hoja que abre "Filtros (n)".
import { useEffect, useState } from "react";
import { useLocation, useNavigationType } from "react-router";
import { DiscoverFilters, SortSelect } from "../components/DiscoverFilters";
import { Modal } from "../components/Modal";
import { NumberedPagination } from "../components/NumberedPagination";
import { TITLE_GRID_CLASS, TitleCard, TitleCardSkeleton } from "../components/TitleCard";
import { TypeFilter } from "../components/TypeFilter";
import { Button } from "../components/ui/Button";
import { Card } from "../components/ui/Card";
import { EmptyState } from "../components/ui/EmptyState";
import { ErrorState } from "../components/ui/ErrorState";
import { FilterIcon } from "../components/ui/icons";
import { useDiscoverFilters } from "../hooks/useDiscoverFilters";
import { getErrorMessage } from "../lib/api";
import {
  DISCOVER_LIMIT,
  countActiveFilters,
  genresForType,
  toDiscoverQuery,
} from "../lib/discover";
import { useGetDiscoverTitlesQuery, useGetTitleFilterOptionsQuery } from "../store/api";

export const Discover = () => {
  const { filters, setFilters, setPage, clearFilters, hasFilters } = useDiscoverFilters();
  const [sheetOpen, setSheetOpen] = useState(false);
  const location = useLocation();
  const navigationType = useNavigationType();
  const from = `${location.pathname}${location.search}`;
  const currentYear = new Date().getFullYear();

  const options = useGetTitleFilterOptionsQuery();
  // `data` conserva el último resultado mientras se pide otro (isFetching): la grilla no parpadea al paginar.
  // `currentData` es solo el de estos filtros.
  const { data, currentData, isLoading, isFetching, error, refetch } = useGetDiscoverTitlesQuery(
    toDiscoverQuery(filters),
  );

  // Al cambiar de página, volver arriba. Con "atrás" no: ahí se recupera donde se estaba (hooks/useScrollMemory).
  useEffect(() => {
    if (navigationType !== "POP") window.scrollTo({ top: 0 });
    // Solo cuando cambia la página.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters.page]);

  // Un link con ?page=999: el backend contesta bien, pero sin títulos. Se corrige a la última página que existe.
  const lastPage = currentData?.meta.totalPages ?? 0;
  const pastTheEnd = !!currentData && currentData.data.length === 0 && currentData.meta.total > 0;
  useEffect(() => {
    if (pastTheEnd && filters.page > lastPage) setPage(lastPage, true);
    // setPage cambia en cada render; alcanza con mirar estos tres.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pastTheEnd, filters.page, lastPage]);

  const changeType = (type: typeof filters.type) => {
    // Al pasar de pestaña se sacan los géneros que ahí no existen (ej.: Reality en Películas).
    const available = options.data ? genresForType(options.data, type) : null;
    setFilters({
      type,
      genre: available ? filters.genre.filter((genre) => available.includes(genre)) : filters.genre,
    });
  };

  const titles = data?.data ?? [];
  const activeCount = countActiveFilters(filters);
  const filtersProps = {
    filters,
    options: options.data,
    optionsError: options.error,
    onRetryOptions: options.refetch,
    currentYear,
    onChange: setFilters,
  };

  return (
    <section className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-3xl font-bold tracking-tight text-text">Descubrir</h1>
        <p className="text-muted">
          Encontrá tu próxima película o serie: filtrá por género, año y plataforma.
        </p>
      </div>

      <div className="flex flex-wrap items-end justify-between gap-3">
        <TypeFilter value={filters.type} onChange={changeType} />
        {/* Celular: un botón abre los filtros. Escritorio: el orden va acá y los filtros, abajo. */}
        <div className="flex items-center gap-2 md:hidden">
          <Button variant="secondary" size="sm" onClick={() => setSheetOpen(true)}>
            <FilterIcon className="size-4" />
            Filtros ({activeCount})
          </Button>
          {hasFilters && (
            <Button variant="secondary" size="sm" onClick={clearFilters}>
              Limpiar filtros
            </Button>
          )}
        </div>
        <div className="hidden md:block">
          <SortSelect value={filters.sort} onChange={(sort) => setFilters({ sort })} />
        </div>
      </div>

      <Card className="hidden flex-col gap-4 md:flex">
        <DiscoverFilters {...filtersProps} />
        {hasFilters && (
          <div>
            <Button variant="secondary" size="sm" onClick={clearFilters}>
              Limpiar filtros
            </Button>
          </div>
        )}
      </Card>

      {sheetOpen && (
        <Modal title="Filtros" variant="sheet" onClose={() => setSheetOpen(false)}>
          <div className="flex flex-col gap-4 p-2">
            <h2 aria-hidden="true" className="text-lg font-semibold">
              Filtros
            </h2>
            <DiscoverFilters {...filtersProps} showSort />
            {/* Pegados abajo de la hoja: se ven aunque haya que scrollear los filtros. */}
            <div className="sticky bottom-0 -mx-2 -mb-2 flex gap-2 border-t border-border bg-surface p-2">
              <Button
                variant="secondary"
                className="flex-1"
                onClick={clearFilters}
                disabled={!hasFilters}
              >
                Limpiar filtros
              </Button>
              <Button className="flex-1" onClick={() => setSheetOpen(false)}>
                {data ? `Ver ${data.meta.total} títulos` : "Ver títulos"}
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {error && (
        <ErrorState
          title="No se pudo cargar Descubrir"
          message={getErrorMessage(error)}
          onRetry={refetch}
          retrying={isFetching}
        />
      )}

      {/* Mientras carga: la grilla con skeletons (el texto queda para lectores de pantalla). */}
      {isLoading && (
        <>
          <p role="status" className="sr-only">
            Cargando títulos...
          </p>
          <ul className={TITLE_GRID_CLASS}>
            {Array.from({ length: DISCOVER_LIMIT }, (_, index) => (
              <li key={index} className="flex">
                <TitleCardSkeleton />
              </li>
            ))}
          </ul>
        </>
      )}

      {!error && data && titles.length === 0 && !pastTheEnd && (
        <EmptyState
          title={
            hasFilters ? "No hay títulos con esos filtros" : "Todavía no hay títulos para mostrar"
          }
          description={
            hasFilters
              ? "Probá con otro género, otros años u otra plataforma."
              : "Cuando un administrador cargue títulos, van a aparecer acá."
          }
          action={
            hasFilters ? (
              <Button variant="secondary" size="sm" onClick={clearFilters}>
                Limpiar filtros
              </Button>
            ) : undefined
          }
        />
      )}

      {!error && data && titles.length > 0 && (
        <>
          <ul
            className={`${TITLE_GRID_CLASS} transition-opacity ${isFetching ? "opacity-50" : ""}`}
          >
            {titles.map((title) => (
              <li key={title._id} className="flex">
                <TitleCard title={title} from={from} />
              </li>
            ))}
          </ul>
          <NumberedPagination
            page={data.meta.page}
            totalPages={data.meta.totalPages}
            total={data.meta.total}
            limit={data.meta.limit}
            onChange={(page) => setPage(page)}
          />
        </>
      )}
    </section>
  );
};
