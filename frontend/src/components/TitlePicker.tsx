// Selector de títulos con pósters (DF62): un modal de pantalla completa para ELEGIR títulos al crear o editar una
// reseña o una lista (admin y usuario). Los títulos vienen traducidos y cuesta encontrarlos escribiendo: se
// reconocen mucho más fácil por el póster.
// Reutiliza Descubrir (DF57): el mismo listado (GET /titulos con géneros, años, plataforma y orden), los mismos filtros
// (DiscoverFilters), la pestaña Todo / Películas / Series (TypeFilter) y la paginación numerada. Lo único propio es
// que el estado vive en el componente y NO en la URL (useLocalDiscoverFilters), y la búsqueda por texto (con debounce,
// por título y por título original sin distinguir tildes, DF61).
// Dos modos:
//   - "single" (reseñas): se marca UN póster (marcar otro desmarca el anterior) y "Aceptar" entrega ese título.
//   - "multiple" (listas): se marcan varios, también de distintas páginas y búsquedas (la selección se conserva en un
//     Map por id) y "Agregar (n)" los entrega todos juntos.
// Nada navega al detalle desde acá. onConfirm puede ser async: mientras espera, los botones quedan en "cargando".
import { useEffect, useRef, useState } from "react";
import { useLocalDiscoverFilters } from "../hooks/useLocalDiscoverFilters";
import { getErrorMessage } from "../lib/api";
import {
  DISCOVER_LIMIT,
  countActiveFilters,
  genresForType,
  toDiscoverQuery,
} from "../lib/discover";
import { useGetDiscoverTitlesQuery, useGetTitleFilterOptionsQuery } from "../store/api";
import type { Title } from "../types/title";
import { DiscoverFilters, SortSelect } from "./DiscoverFilters";
import { Modal } from "./Modal";
import { NumberedPagination } from "./NumberedPagination";
import { PickerTitleCard, TitleCardSkeleton } from "./TitleCard";
import { TypeFilter } from "./TypeFilter";
import { Button } from "./ui/Button";
import { EmptyState } from "./ui/EmptyState";
import { ErrorState } from "./ui/ErrorState";
import { FilterIcon, SearchIcon, XIcon } from "./ui/icons";

const DEBOUNCE_MS = 300;

// En el selector entran más pósters por fila que en Descubrir: 3 en celular, para ver bastantes sin scrollear tanto.
const PICKER_GRID_CLASS =
  "grid grid-cols-3 gap-x-3 gap-y-5 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6";

interface TitlePickerProps {
  mode: "single" | "multiple";
  // Encabezado (ej.: "Elegí un título", "Agregar títulos a la lista").
  heading: string;
  // single: el título elegido hoy, que aparece marcado si está en la página.
  current?: Title | null;
  // Títulos bloqueados (ej.: los que ya están en la lista) y el texto con que se marcan.
  disabledIds?: readonly string[];
  disabledLabel?: string;
  // Títulos con un aviso que NO bloquea (ej.: "Ya reseñado": se puede elegir igual, el backend avisa con un 409).
  noteIds?: ReadonlySet<string>;
  noteLabel?: string;
  // Texto del botón de confirmar en single (en multiple siempre es "Agregar (n)").
  confirmLabel?: string;
  onConfirm: (titles: Title[]) => void | Promise<void>;
  onClose: () => void;
}

export const TitlePicker = ({
  mode,
  heading,
  current = null,
  disabledIds = [],
  disabledLabel = "Ya en la lista",
  noteIds,
  noteLabel = "Ya reseñado",
  confirmLabel = "Aceptar",
  onConfirm,
  onClose,
}: TitlePickerProps) => {
  const { filters, setFilters, setPage, clearFilters, hasFilters } = useLocalDiscoverFilters();
  const [text, setText] = useState("");
  const [search, setSearch] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  // Lo marcado, por id: en multiple se conserva al cambiar de página o de búsqueda.
  const [selected, setSelected] = useState<ReadonlyMap<string, Title>>(
    () => new Map(mode === "single" && current ? [[current._id, current]] : []),
  );
  const gridRef = useRef<HTMLDivElement>(null);
  const currentYear = new Date().getFullYear();

  // Buscar al dejar de escribir: cada tecla no pide una página. Buscar vuelve a la página 1.
  useEffect(() => {
    const timer = setTimeout(() => {
      const next = text.trim();
      if (next === search) return;
      setSearch(next);
      setFilters({ page: 1 });
    }, DEBOUNCE_MS);
    return () => clearTimeout(timer);
    // setFilters cambia en cada render y `search` solo lo cambia este mismo efecto: alcanza con mirar el texto.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);

  const options = useGetTitleFilterOptionsQuery();
  // `data` conserva la página anterior mientras llega la nueva (isFetching): la grilla no parpadea.
  const { data, isLoading, isFetching, error, refetch } = useGetDiscoverTitlesQuery({
    ...toDiscoverQuery(filters),
    search: search || undefined,
  });

  // Al cambiar de página, la grilla vuelve arriba.
  useEffect(() => {
    gridRef.current?.scrollTo({ top: 0 });
  }, [filters.page]);

  const titles = data?.data ?? [];
  const activeCount = countActiveFilters(filters);

  const changeType = (type: typeof filters.type) => {
    // Al pasar de pestaña se sacan los géneros que ahí no existen (ej.: Reality en Películas).
    const available = options.data ? genresForType(options.data, type) : null;
    setFilters({
      type,
      genre: available ? filters.genre.filter((genre) => available.includes(genre)) : filters.genre,
    });
  };

  const toggle = (title: Title) => {
    setSelected((previous) => {
      const next = new Map(previous);
      if (next.has(title._id)) next.delete(title._id);
      else {
        // En single, marcar uno desmarca el anterior.
        if (mode === "single") next.clear();
        next.set(title._id, title);
      }
      return next;
    });
  };

  const handleConfirm = async () => {
    setConfirming(true);
    try {
      await onConfirm([...selected.values()]);
    } finally {
      setConfirming(false);
    }
  };

  const count = selected.size;

  return (
    <Modal title={heading} onClose={onClose} dismissible={!confirming} variant="full">
      {/* Encabezado fijo: título, buscador, pestañas y filtros. */}
      <div className="flex flex-col gap-3 border-b border-border p-3 sm:p-4">
        <div className="flex items-center justify-between gap-3">
          <h2 aria-hidden="true" className="text-lg font-semibold">
            {heading}
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={confirming}
            aria-label="Cerrar"
            className="flex size-9 items-center justify-center rounded-lg border border-border bg-surface-2 text-text transition hover:border-gold hover:text-gold disabled:opacity-40"
          >
            <XIcon className="size-4" />
          </button>
        </div>

        <label className="relative block">
          <span className="sr-only">Buscar por título o título original</span>
          <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
          <input
            type="search"
            value={text}
            onChange={(event) => setText(event.target.value)}
            maxLength={100}
            autoComplete="off"
            placeholder="Buscar por título o título original"
            className="w-full rounded-lg border border-border bg-surface py-2 pr-3 pl-9 text-sm text-text"
          />
        </label>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <TypeFilter value={filters.type} onChange={changeType} />
          <Button
            variant="secondary"
            size="sm"
            aria-expanded={filtersOpen}
            onClick={() => setFiltersOpen((open) => !open)}
          >
            <FilterIcon className="size-4" />
            Filtros ({activeCount})
          </Button>
        </div>

        {filtersOpen && (
          <div className="flex max-h-[40dvh] flex-col gap-3 overflow-y-auto rounded-xl border border-border bg-surface-2 p-3">
            <DiscoverFilters
              filters={filters}
              options={options.data}
              optionsError={options.error}
              onRetryOptions={options.refetch}
              currentYear={currentYear}
              onChange={setFilters}
              showSort
            />
            <div className="flex gap-2">
              <Button variant="secondary" size="sm" onClick={clearFilters} disabled={!hasFilters}>
                Limpiar filtros
              </Button>
              <Button size="sm" onClick={() => setFiltersOpen(false)}>
                Ver {data ? `${data.meta.total} títulos` : "títulos"}
              </Button>
            </div>
          </div>
        )}
        {/* Con los filtros cerrados, el orden sigue a mano en escritorio. */}
        {!filtersOpen && (
          <div className="hidden max-w-xs sm:block">
            <SortSelect value={filters.sort} onChange={(sort) => setFilters({ sort })} />
          </div>
        )}
      </div>

      {/* La grilla es lo único que scrollea. */}
      <div ref={gridRef} className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-4">
        {error && (
          <ErrorState
            title="No se pudieron cargar los títulos"
            message={getErrorMessage(error)}
            onRetry={refetch}
            retrying={isFetching}
          />
        )}

        {isLoading && (
          <>
            <p role="status" className="sr-only">
              Cargando títulos...
            </p>
            <ul className={PICKER_GRID_CLASS}>
              {Array.from({ length: DISCOVER_LIMIT }, (_, index) => (
                <li key={index} className="flex">
                  <TitleCardSkeleton />
                </li>
              ))}
            </ul>
          </>
        )}

        {!error && data && titles.length === 0 && (
          <EmptyState
            title={
              search ? `No encontramos títulos para "${search}"` : "No hay títulos con esos filtros"
            }
            description="Probá con otro nombre (también sirve el título original) o sacá algún filtro."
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
          <div className="flex flex-col gap-6">
            <ul
              className={`${PICKER_GRID_CLASS} transition-opacity ${isFetching ? "opacity-50" : ""}`}
            >
              {titles.map((title) => (
                <li key={title._id} className="flex">
                  <PickerTitleCard
                    title={title}
                    selected={selected.has(title._id)}
                    disabledLabel={disabledIds.includes(title._id) ? disabledLabel : undefined}
                    noteLabel={noteIds?.has(title._id) ? noteLabel : undefined}
                    onToggle={() => toggle(title)}
                  />
                </li>
              ))}
            </ul>
            <NumberedPagination
              page={data.meta.page}
              totalPages={data.meta.totalPages}
              total={data.meta.total}
              limit={data.meta.limit}
              onChange={setPage}
            />
          </div>
        )}
      </div>

      {/* Pie fijo: la acción siempre a la vista. */}
      <div className="flex items-center justify-between gap-3 border-t border-border bg-surface p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:p-4">
        <p role="status" className="min-w-0 text-sm text-muted">
          {mode === "multiple"
            ? count === 0
              ? "Tocá los pósters para marcarlos"
              : count === 1
                ? "1 título marcado"
                : `${count} títulos marcados`
            : count === 0
              ? "Tocá un póster para elegirlo"
              : [...selected.values()][0].title}
        </p>
        <div className="flex shrink-0 gap-2">
          <Button variant="secondary" onClick={onClose} disabled={confirming}>
            Cancelar
          </Button>
          <Button onClick={handleConfirm} disabled={count === 0} loading={confirming}>
            {mode === "multiple" ? `Agregar (${count})` : confirmLabel}
          </Button>
        </div>
      </div>
    </Modal>
  );
};
