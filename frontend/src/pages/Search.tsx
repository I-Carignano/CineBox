// Page: ruta pública "/buscar?q=". Primero los resultados del catálogo (/api/titulos?search=) y abajo
// "Más resultados" (de TMDB, /api/tmdb/buscar). Un resultado de TMDB que ya está en el catálogo (localId)
// linkea al detalle; si no, al abrirlo se trae de TMDB (GET /api/titulos/tmdb/:type/:tmdbId) y se navega
// al detalle con el _id que devuelve. El texto y el tipo viven en la URL (?q=&type=&page=).
import { skipToken } from "@reduxjs/toolkit/query";
import { useEffect, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router";
import { Pagination } from "../components/Pagination";
import {
  TITLE_GRID_CLASS,
  TitleCard,
  TitleCardSkeleton,
  TmdbResultCard,
} from "../components/TitleCard";
import { TypeFilter } from "../components/TypeFilter";
import { EmptyState } from "../components/ui/EmptyState";
import { ErrorState } from "../components/ui/ErrorState";
import { SearchIcon } from "../components/ui/icons";
import { getErrorMessage, getErrorStatus } from "../lib/api";
import { TITLE_TYPES, type TitleType } from "../lib/titles";
import { useGetTitlesQuery, useOpenTmdbTitleMutation, useSearchTmdbQuery } from "../store/api";
import type { TmdbSearchResult } from "../types/title";

const DEBOUNCE_MS = 300;
const LOCAL_LIMIT = 12;
const MAX_QUERY_LENGTH = 100;

const GridSkeleton = ({ label, count }: { label: string; count: number }) => (
  <>
    <p role="status" className="sr-only">
      {label}
    </p>
    <ul className={TITLE_GRID_CLASS}>
      {Array.from({ length: count }, (_, index) => (
        <li key={index} className="flex">
          <TitleCardSkeleton />
        </li>
      ))}
    </ul>
  </>
);

const resultKey = (result: TmdbSearchResult) => `${result.type}-${result.tmdbId}`;

export const Search = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const from = `${location.pathname}${location.search}`;

  const q = (searchParams.get("q") ?? "").trim().slice(0, MAX_QUERY_LENGTH);
  const type = TITLE_TYPES.find((value) => value === searchParams.get("type"));
  const pageParam = Number(searchParams.get("page"));
  const tmdbPage = Number.isInteger(pageParam) && pageParam >= 1 && pageParam <= 500 ? pageParam : 1;

  // Escribe en la URL solo lo que no es default. replace: tipear no llena el historial de entradas.
  const updateParams = (changes: { q?: string; type?: TitleType; page?: number }, replace = false) => {
    const next = { q, type, page: 1, ...changes };
    const params = new URLSearchParams();
    if (next.q) params.set("q", next.q);
    if (next.type) params.set("type", next.type);
    if (next.page > 1) params.set("page", String(next.page));
    setSearchParams(params, { replace });
  };

  // Lo que se está tipeando. Debounce: recién al dejar de tipear 300 ms pasa a la URL (y se busca).
  const [text, setText] = useState(q);
  useEffect(() => {
    const timer = setTimeout(() => {
      const next = text.trim();
      if (next !== q) updateParams({ q: next }, true);
    }, DEBOUNCE_MS);
    return () => clearTimeout(timer);
    // Solo depende del texto: si dependiera de updateParams (nuevo en cada render) el timer no terminaría nunca.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);

  // Si la URL cambia desde afuera (el buscador del header, "Atrás"), el input la sigue.
  useEffect(() => {
    setText(q);
  }, [q]);

  // Sin texto no se pide nada (skipToken).
  const local = useGetTitlesQuery(
    q
      ? { page: 1, limit: LOCAL_LIMIT, search: q, type, sortBy: "tmdbRating", sortOrder: "desc" }
      : skipToken,
  );
  const tmdb = useSearchTmdbQuery(q ? { q, type: type ?? "all", page: tmdbPage } : skipToken);

  const [openTmdbTitle] = useOpenTmdbTitleMutation();
  const [openingKey, setOpeningKey] = useState<string | null>(null);
  const [openError, setOpenError] = useState<string | null>(null);

  const handleOpen = async (result: TmdbSearchResult) => {
    setOpenError(null);
    setOpeningKey(resultKey(result));
    try {
      const title = await openTmdbTitle({ type: result.type, tmdbId: result.tmdbId }).unwrap();
      navigate(`/titulos/${title._id}`, { state: { from } });
    } catch (err) {
      // El 404 del backend nombra al proveedor: acá va un mensaje propio.
      const reason = getErrorStatus(err) === 404 ? "ya no está disponible" : getErrorMessage(err);
      setOpenError(`No se pudo abrir "${result.title}": ${reason}`);
      setOpeningKey(null);
    }
  };

  // Lo que ya aparece arriba (catálogo) no se repite en TMDB.
  const localIds = new Set(local.data?.data.map((title) => title._id));
  const tmdbResults = (tmdb.data?.data ?? []).filter(
    (result) => !result.localId || !localIds.has(result.localId),
  );

  return (
    <section className="flex flex-col gap-6">
      <header className="flex flex-col gap-4">
        <h1 className="text-3xl font-bold tracking-tight">Buscar</h1>
        <form role="search" onSubmit={(event) => event.preventDefault()} className="flex flex-col gap-3">
          <label htmlFor="search-page-input" className="sr-only">
            Buscar películas y series
          </label>
          <div className="relative">
            <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted" />
            <input
              id="search-page-input"
              type="search"
              value={text}
              onChange={(event) => setText(event.target.value)}
              placeholder="Buscá una película o serie..."
              maxLength={MAX_QUERY_LENGTH}
              autoFocus={!q}
              className="w-full rounded-xl border border-border bg-surface py-3 pr-3 pl-10 text-text placeholder:text-muted"
            />
          </div>
          <div className="self-start">
            <TypeFilter value={type} onChange={(value) => updateParams({ type: value })} />
          </div>
        </form>
      </header>

      {!q && (
        <EmptyState
          icon={<SearchIcon className="size-6" />}
          title="¿Qué querés calificar?"
          description="Escribí el nombre de una película o serie: primero te mostramos lo que ya está en CineBox y después más resultados para sumar."
        />
      )}

      {q && (
        <section aria-labelledby="resultados-catalogo" className="flex flex-col gap-3">
          <h2 id="resultados-catalogo" className="border-l-4 border-gold pl-3 text-xl font-semibold">
            En CineBox
          </h2>
          {local.isLoading && <GridSkeleton label="Buscando en el catálogo..." count={6} />}
          {local.error && (
            <ErrorState
              title="No se pudo buscar en el catálogo"
              message={getErrorMessage(local.error)}
              onRetry={local.refetch}
              retrying={local.isFetching}
            />
          )}
          {local.data && local.data.data.length === 0 && (
            <p className="text-sm text-muted">No hay resultados en el catálogo para "{q}".</p>
          )}
          {local.data && local.data.data.length > 0 && (
            <ul className={`${TITLE_GRID_CLASS} transition-opacity ${local.isFetching ? "opacity-50" : ""}`}>
              {local.data.data.map((title) => (
                <li key={title._id} className="flex">
                  <TitleCard title={title} from={from} />
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {q && (
        <section aria-labelledby="resultados-tmdb" className="flex flex-col gap-3">
          <h2 id="resultados-tmdb" className="border-l-4 border-gold pl-3 text-xl font-semibold">
            Más resultados
          </h2>
          {openError && (
            <p role="alert" className="rounded border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-red-300">
              {openError}
            </p>
          )}
          {tmdb.isLoading && <GridSkeleton label="Buscando más resultados..." count={12} />}
          {tmdb.error && (
            <ErrorState
              title="No se pudieron buscar más resultados"
              message={getErrorMessage(tmdb.error)}
              onRetry={tmdb.refetch}
              retrying={tmdb.isFetching}
            />
          )}
          {tmdb.data && tmdbResults.length === 0 && (
            <p className="text-sm text-muted">
              {tmdb.data.data.length === 0
                ? `No encontramos más resultados para "${q}".`
                : "Todos los resultados de esta página ya están en el catálogo."}
            </p>
          )}
          {tmdb.data && tmdbResults.length > 0 && (
            <ul className={`${TITLE_GRID_CLASS} transition-opacity ${tmdb.isFetching ? "opacity-50" : ""}`}>
              {tmdbResults.map((result) => (
                <li key={resultKey(result)} className="flex">
                  <TmdbResultCard
                    result={result}
                    from={from}
                    busy={openingKey === resultKey(result)}
                    onOpen={handleOpen}
                  />
                </li>
              ))}
            </ul>
          )}
          {tmdb.data && (
            <Pagination
              page={tmdb.data.meta.page}
              totalPages={Math.min(tmdb.data.meta.totalPages, 500)}
              onChange={(page) => updateParams({ page })}
            />
          )}
        </section>
      )}
    </section>
  );
};
