// Page: ruta pública "/titulos" (el catálogo para calificar): grilla con pestañas Todo / Películas / Series, género,
// orden y paginación. Los filtros viven en la URL.
import { useEffect } from "react";
import { useLocation, useNavigationType } from "react-router";
import { Pagination } from "../components/Pagination";
import { SelectField } from "../components/SelectField";
import { TITLE_GRID_CLASS, TitleCard, TitleCardSkeleton } from "../components/TitleCard";
import { TypeFilter } from "../components/TypeFilter";
import { Button } from "../components/ui/Button";
import { EmptyState } from "../components/ui/EmptyState";
import { ErrorState } from "../components/ui/ErrorState";
import { useTitleFilters } from "../hooks/useTitleFilters";
import { getErrorMessage } from "../lib/api";
import { GENRES, GENRE_LABELS, SORT_OPTIONS, TYPE_PLURAL_LABELS } from "../lib/titles";
import { useGetTitlesQuery } from "../store/api";
import type { TitleFilters } from "../types/title";

export const TitlesCatalog = () => {
  const { filters, setFilters, clearFilters, hasActiveFilters } = useTitleFilters("catalog");
  const location = useLocation();
  const from = `${location.pathname}${location.search}`;
  // `data` conserva el último resultado mientras se pide otro (isFetching): la grilla no parpadea al paginar.
  const { data, isLoading, isFetching, error, refetch } = useGetTitlesQuery(filters);

  // Al cambiar de página o de género, volver arriba (los links de géneros del pie no cambian de ruta). Con "atrás"
  // no: ahí se recupera donde se estaba (hooks/useScrollMemory).
  const navigationType = useNavigationType();
  useEffect(() => {
    if (navigationType !== "POP") window.scrollTo({ top: 0 });
    // Solo cuando cambian la página o el género.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters.page, filters.genre]);

  const titles = data?.data ?? [];
  const noun = filters.type ? TYPE_PLURAL_LABELS[filters.type].toLowerCase() : "títulos";

  return (
    <section className="flex flex-col gap-6">
      <h1 className="text-3xl font-bold tracking-tight text-text">Catálogo</h1>

      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <TypeFilter value={filters.type} onChange={(type) => setFilters({ type })} />
          <div className="flex flex-wrap items-end gap-3">
            <SelectField
              label="Género"
              value={filters.genre ?? ""}
              onChange={(event) =>
                setFilters({ genre: GENRES.find((genre) => genre === event.target.value) })
              }
            >
              <option value="">Todos</option>
              {GENRES.map((genre) => (
                <option key={genre} value={genre}>
                  {GENRE_LABELS[genre]}
                </option>
              ))}
            </SelectField>
            <SelectField
              label="Ordenar por"
              value={`${filters.sortBy}:${filters.sortOrder}`}
              onChange={(event) => {
                // El value sale de SORT_OPTIONS ("campo:sentido"), así que el split es seguro.
                const [sortBy, sortOrder] = event.target.value.split(":") as [
                  TitleFilters["sortBy"],
                  TitleFilters["sortOrder"],
                ];
                setFilters({ sortBy, sortOrder });
              }}
            >
              {SORT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </SelectField>
          </div>
        </div>

        {error && (
          <ErrorState
            title="No se pudo cargar el catálogo"
            message={getErrorMessage(error)}
            onRetry={refetch}
            retrying={isFetching}
          />
        )}

        {/* Mientras carga: la grilla con skeletons (el texto queda para lectores de pantalla). */}
        {isLoading && (
          <>
            <p role="status" className="sr-only">
              Cargando catálogo...
            </p>
            <ul className={TITLE_GRID_CLASS}>
              {Array.from({ length: 12 }, (_, index) => (
                <li key={index} className="flex">
                  <TitleCardSkeleton />
                </li>
              ))}
            </ul>
          </>
        )}

        {data &&
          titles.length === 0 &&
          (hasActiveFilters || filters.page > 1 ? (
            <EmptyState
              title={`No hay ${noun} que coincidan con los filtros`}
              description="Probá con otro género o sacá los filtros."
              action={
                <Button variant="secondary" size="sm" onClick={clearFilters}>
                  Limpiar filtros
                </Button>
              }
            />
          ) : (
            <EmptyState
              title={`Todavía no hay ${noun} en el catálogo`}
              description="Cuando un administrador cargue o importe títulos, van a aparecer acá."
            />
          ))}

        {data && titles.length > 0 && (
          <>
            <p role="status" className="text-sm text-muted">
              {data.meta.total} {data.meta.total === 1 ? "título" : "títulos"}
            </p>
            <ul
              className={`${TITLE_GRID_CLASS} transition-opacity ${isFetching ? "opacity-50" : ""}`}
            >
              {titles.map((title) => (
                <li key={title._id} className="flex">
                  <TitleCard title={title} from={from} />
                </li>
              ))}
            </ul>
            <Pagination
              page={data.meta.page}
              totalPages={data.meta.totalPages}
              onChange={(page) => setFilters({ page })}
            />
          </>
        )}
      </div>
    </section>
  );
};
