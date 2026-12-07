// Filtros de Descubrir (DF57): géneros (varios), plataforma (una, con su logo), años desde / hasta y, si se pide, el
// orden. Es el mismo bloque en escritorio (panel fijo arriba de la grilla) y en celular (adentro de la hoja que abre
// "Filtros (n)"). No guarda nada: lee los filtros de la URL y avisa cada cambio con onChange. Las opciones salen de
// GET /api/titulos/filtros según la pestaña: un género que no tiene películas no se ofrece en "Películas".
import type { ReactNode } from "react";
import { genresForType, visibleProviders, yearRange } from "../lib/discover";
import { DISCOVER_SORTS, DISCOVER_SORT_LABELS, GENRE_LABELS, type Genre } from "../lib/titles";
import { getErrorMessage } from "../lib/api";
import type { DiscoverFilters as Filters, TitleFilterOptions } from "../types/title";
import { SelectField } from "./SelectField";
import { Button } from "./ui/Button";
import { Chip } from "./ui/Chip";
import { Skeleton } from "./ui/Skeleton";

interface DiscoverFiltersProps {
  filters: Filters;
  options: TitleFilterOptions | undefined;
  optionsError: unknown;
  onRetryOptions: () => void;
  currentYear: number;
  onChange: (changes: Partial<Filters>) => void;
  // El orden va aparte en escritorio (junto a las pestañas) y acá adentro en el celular.
  showSort?: boolean;
}

const Group = ({ title, children }: { title: string; children: ReactNode }) => (
  <div className="flex flex-col gap-2">
    <h3 className="text-xs font-semibold tracking-wider text-gold uppercase">{title}</h3>
    {children}
  </div>
);

// La lista de años más el que vino en la URL, por si ya no está en el rango (así el select no miente).
const withYear = (years: number[], value: number | undefined): number[] =>
  value === undefined || years.includes(value) ? years : [...years, value].sort((a, b) => b - a);

export const SortSelect = ({
  value,
  onChange,
}: {
  value: Filters["sort"];
  onChange: (sort: Filters["sort"]) => void;
}) => (
  <SelectField
    label="Ordenar por"
    value={value}
    onChange={(event) =>
      onChange(DISCOVER_SORTS.find((sort) => sort === event.target.value) ?? "popular")
    }
  >
    {DISCOVER_SORTS.map((sort) => (
      <option key={sort} value={sort}>
        {DISCOVER_SORT_LABELS[sort]}
      </option>
    ))}
  </SelectField>
);

export const DiscoverFilters = ({
  filters,
  options,
  optionsError,
  onRetryOptions,
  currentYear,
  onChange,
  showSort = false,
}: DiscoverFiltersProps) => {
  if (optionsError) {
    return (
      <div role="alert" className="flex flex-col items-start gap-2 text-sm">
        <p className="text-red-300">No se pudieron cargar las opciones de los filtros.</p>
        <p className="text-muted">{getErrorMessage(optionsError)}</p>
        <Button variant="secondary" size="sm" onClick={onRetryOptions}>
          Reintentar
        </Button>
      </div>
    );
  }

  if (!options) {
    return (
      <div className="flex flex-col gap-4" aria-busy="true">
        <p role="status" className="sr-only">
          Cargando filtros...
        </p>
        <div className="flex flex-wrap gap-2">
          {Array.from({ length: 8 }, (_, index) => (
            <Skeleton key={index} className="h-8 w-24 rounded-full" />
          ))}
        </div>
        <Skeleton className="h-9 w-full max-w-md" />
      </div>
    );
  }

  const genres = genresForType(options, filters.type);
  const providers = visibleProviders(options.providers);
  const years = yearRange(options, currentYear);
  const toggleGenre = (genre: Genre) =>
    onChange({
      genre: filters.genre.includes(genre)
        ? filters.genre.filter((picked) => picked !== genre)
        : [...filters.genre, genre],
    });

  return (
    <div className="flex flex-col gap-5">
      <Group title="Géneros">
        <div className="flex flex-wrap gap-2">
          {genres.map((genre) => (
            <Chip
              key={genre}
              active={filters.genre.includes(genre)}
              onClick={() => toggleGenre(genre)}
            >
              {GENRE_LABELS[genre]}
            </Chip>
          ))}
        </div>
      </Group>

      {providers.length > 0 && (
        <Group title="Plataforma">
          <div className="flex flex-wrap gap-2">
            {providers.map(({ provider, logoUrl }) => {
              const active = filters.provider === provider;
              return (
                <button
                  key={provider}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onChange({ provider: active ? undefined : provider })}
                  className={`inline-flex items-center gap-2 rounded-full border py-1 pr-3 pl-1 text-sm font-medium transition ${
                    active
                      ? "border-gold bg-gold text-on-gold"
                      : "border-border bg-surface-2 text-text hover:border-gold"
                  }`}
                >
                  {logoUrl ? (
                    <img
                      src={logoUrl}
                      alt=""
                      width={24}
                      height={24}
                      loading="lazy"
                      className="size-6 rounded-full"
                    />
                  ) : (
                    <span aria-hidden="true" className="size-6 rounded-full bg-surface" />
                  )}
                  {provider}
                </button>
              );
            })}
          </div>
        </Group>
      )}

      <div className="flex flex-wrap items-end gap-3">
        <SelectField
          label="Año desde"
          value={filters.yearFrom ?? ""}
          onChange={(event) =>
            onChange({ yearFrom: event.target.value ? Number(event.target.value) : undefined })
          }
        >
          <option value="">Cualquiera</option>
          {withYear(
            years.filter((year) => filters.yearTo === undefined || year <= filters.yearTo),
            filters.yearFrom,
          ).map((year) => (
            <option key={year} value={year}>
              {year}
            </option>
          ))}
        </SelectField>
        <SelectField
          label="Año hasta"
          value={filters.yearTo ?? ""}
          onChange={(event) =>
            onChange({ yearTo: event.target.value ? Number(event.target.value) : undefined })
          }
        >
          <option value="">Cualquiera</option>
          {withYear(
            years.filter((year) => filters.yearFrom === undefined || year >= filters.yearFrom),
            filters.yearTo,
          ).map((year) => (
            <option key={year} value={year}>
              {year}
            </option>
          ))}
        </SelectField>
        {showSort && <SortSelect value={filters.sort} onChange={(sort) => onChange({ sort })} />}
      </div>
    </div>
  );
};
