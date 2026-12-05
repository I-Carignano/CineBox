// Page: ruta pública "/buscar?q=". Una sola grilla (DF49) con lo que hay en CineBox (/api/titulos?search=) y lo de
// afuera (/api/tmdb/buscar), sin distinguirlos: primero lo de CineBox. Cómo se mezclan está en lib/search.
// Abrir uno que todavía no está lo trae al catálogo (GET /api/titulos/tmdb/:type/:tmdbId) y navega a su detalle.
// El texto, el tipo y la página viven en la URL (?q=&type=&page=).
import { skipToken } from "@reduxjs/toolkit/query";
import { useEffect, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router";
import { Pagination } from "../components/Pagination";
import { SearchResultCard, TITLE_GRID_CLASS, TitleCardSkeleton } from "../components/TitleCard";
import { TypeFilter } from "../components/TypeFilter";
import { Button } from "../components/ui/Button";
import { EmptyState } from "../components/ui/EmptyState";
import { ErrorState } from "../components/ui/ErrorState";
import { SearchIcon } from "../components/ui/icons";
import { getErrorMessage, getErrorStatus } from "../lib/api";
import { LOCAL_FETCH, mergeResults, toSearchId, type SearchItem } from "../lib/search";
import { TITLE_TYPES, type TitleType } from "../lib/titles";
import { useAppDispatch, useAppSelector } from "../store";
import { useGetTitlesQuery, useOpenTmdbTitleMutation, useSearchTmdbQuery } from "../store/api";
import { resultOpened } from "../store/search";

const DEBOUNCE_MS = 300;
const MAX_QUERY_LENGTH = 100;
const NOTHING_OPENED: string[] = [];

const GridSkeleton = () => (
  <>
    <p role="status" className="sr-only">
      Buscando...
    </p>
    <ul className={TITLE_GRID_CLASS}>
      {Array.from({ length: 12 }, (_, index) => (
        <li key={index} className="flex">
          <TitleCardSkeleton />
        </li>
      ))}
    </ul>
  </>
);

export const Search = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const from = `${location.pathname}${location.search}`;

  const q = (searchParams.get("q") ?? "").trim().slice(0, MAX_QUERY_LENGTH);
  const type = TITLE_TYPES.find((value) => value === searchParams.get("type"));
  const pageParam = Number(searchParams.get("page"));
  const page = Number.isInteger(pageParam) && pageParam >= 1 && pageParam <= 500 ? pageParam : 1;

  // Escribe en la URL solo lo que no es default. replace: tipear no llena el historial de entradas.
  const updateParams = (
    changes: { q?: string; type?: TitleType; page?: number },
    replace = false,
  ) => {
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
      ? { page: 1, limit: LOCAL_FETCH, search: q, type, sortBy: "tmdbRating", sortOrder: "desc" }
      : skipToken,
  );
  const external = useSearchTmdbQuery(q ? { q, type: type ?? "all", page } : skipToken);

  const searchId = toSearchId(q, type);
  const opened = useAppSelector((state) => state.search.opened[searchId] ?? NOTHING_OPENED);

  // Una sola espera, un solo error y un solo vacío para las dos fuentes. Se espera a las dos (o a que fallen) para
  // que las tarjetas no cambien de lugar mientras se miran. currentData: lo de ESTA búsqueda, no lo de la anterior.
  const sources = [local, external];
  const loading = sources.some((source) => !source.currentData && !source.error);
  const failed = sources.filter((source) => !source.currentData && source.error);
  const retry = () => failed.forEach((source) => source.refetch());
  const retrying = failed.some((source) => source.isFetching);
  const items = loading
    ? []
    : mergeResults({
        local: local.currentData?.data,
        external: external.currentData?.data,
        opened,
        page,
      });
  const meta = external.currentData?.meta;

  const [openTmdbTitle] = useOpenTmdbTitleMutation();
  const [openingKey, setOpeningKey] = useState<string | null>(null);
  const [openError, setOpenError] = useState<string | null>(null);

  const handleOpen = async (item: SearchItem) => {
    if (item.tmdbId === null) return;
    setOpenError(null);
    setOpeningKey(item.key);
    // Se anota antes de pedirlo: aunque se importe, no cambia de lugar en esta búsqueda.
    dispatch(resultOpened({ search: searchId, key: item.key }));
    try {
      const title = await openTmdbTitle({ type: item.type, tmdbId: item.tmdbId }).unwrap();
      navigate(`/titulos/${title._id}`, { state: { from } });
    } catch (err) {
      // El 404 del backend nombra al proveedor: acá va un mensaje propio.
      const reason = getErrorStatus(err) === 404 ? "ya no está disponible" : getErrorMessage(err);
      setOpenError(`No se pudo abrir "${item.title}": ${reason}`);
      setOpeningKey(null);
    }
  };

  const renderResults = () => {
    if (loading) return <GridSkeleton />;
    if (items.length === 0) {
      // Con una fuente caída no se puede asegurar que no haya nada: es un error, no un vacío.
      if (failed.length > 0) {
        return (
          <ErrorState
            title="No se pudo buscar"
            message={getErrorMessage(failed[0].error)}
            onRetry={retry}
            retrying={retrying}
          />
        );
      }
      return (
        <EmptyState
          icon={<SearchIcon className="size-6" />}
          title={page > 1 ? "No hay más resultados" : `No encontramos nada para "${q}"`}
          description="Probá con otro nombre o con el título original."
        />
      );
    }

    return (
      <>
        {failed.length > 0 && (
          <div role="alert" className="flex flex-wrap items-center gap-3 text-sm text-muted">
            <p>No pudimos traer todos los resultados.</p>
            <Button variant="secondary" size="sm" onClick={retry} loading={retrying}>
              Reintentar
            </Button>
          </div>
        )}
        <ul aria-label={`Resultados para ${q}`} className={TITLE_GRID_CLASS}>
          {items.map((item) => (
            <li key={item.key} className="flex">
              <SearchResultCard
                item={item}
                from={from}
                busy={openingKey === item.key}
                onOpen={handleOpen}
              />
            </li>
          ))}
        </ul>
      </>
    );
  };

  return (
    <section className="flex flex-col gap-6">
      <header className="flex flex-col gap-4">
        <h1 className="text-3xl font-bold tracking-tight">Buscar</h1>
        <form
          role="search"
          onSubmit={(event) => event.preventDefault()}
          className="flex flex-col gap-3"
        >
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
          description="Escribí el nombre de una película o serie."
        />
      )}

      {q && (
        <div className="flex flex-col gap-4">
          {openError && (
            <p
              role="alert"
              className="rounded border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-red-300"
            >
              {openError}
            </p>
          )}
          {renderResults()}
          {!loading && meta && (
            <Pagination
              page={meta.page}
              totalPages={Math.min(meta.totalPages, 500)}
              onChange={(next) => updateParams({ page: next })}
            />
          )}
        </div>
      )}
    </section>
  );
};
