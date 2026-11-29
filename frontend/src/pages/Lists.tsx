// Page: ruta pública "/listas" (F5, DF34): "Listas de la comunidad", la vista pública del modelo List. Las
// listas públicas en grilla de cards (portada de 4 pósters, nombre, dueño y cantidad), con búsqueda por nombre y
// paginación. Búsqueda y página viven en la URL (?q=terror&page=2). Con sesión, "+ Crear mi lista" abre el modal
// para crear una (pública o privada); las propias se ven en "Mis listas", junto al avatar.
// Las del usuario logueado (cualquier rol) se marcan con borde dorado y un lápiz que abre la edición sin navegar.
import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { LIST_GRID_CLASS, ListCard, ListCardSkeleton } from "../components/ListCard";
import { ListFormModal } from "../components/ListFormModal";
import { Pagination } from "../components/Pagination";
import { Button } from "../components/ui/Button";
import { EmptyState } from "../components/ui/EmptyState";
import { ErrorState } from "../components/ui/ErrorState";
import { ListIcon, SearchIcon } from "../components/ui/icons";
import { getErrorMessage } from "../lib/api";
import { useSession } from "../lib/auth-client";
import { LIST_NAME_MAX } from "../lib/lists";
import { useGetListsQuery } from "../store/api";
import type { ListSummary } from "../types/list";

const PAGE_SIZE = 12;
const DEBOUNCE_MS = 300;

export const Lists = () => {
  const { data: session } = useSession();
  const [searchParams, setSearchParams] = useSearchParams();
  const search = (searchParams.get("q") ?? "").trim();
  const pageParam = Number(searchParams.get("page"));
  const page = Number.isInteger(pageParam) && pageParam >= 1 ? pageParam : 1;
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<ListSummary | null>(null);

  // El input escribe en un estado local y, 300 ms después de la última tecla, pasa a la URL (página 1).
  // replace: tipear no llena el historial.
  const [text, setText] = useState(search);
  useEffect(() => {
    const timer = setTimeout(() => {
      const q = text.trim();
      if (q !== search) setSearchParams(q ? { q } : {}, { replace: true });
    }, DEBOUNCE_MS);
    return () => clearTimeout(timer);
    // Solo depende del texto (igual que /buscar): si dependiera de la URL, "Atrás" pelearía con el input.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);

  // Si la URL cambia desde afuera ("Atrás", un link), el input la sigue.
  useEffect(() => {
    setText(search);
  }, [search]);

  const goToPage = (next: number) => {
    const params = new URLSearchParams(searchParams);
    if (next > 1) params.set("page", String(next));
    else params.delete("page");
    setSearchParams(params);
  };

  // Sin estado: el backend devuelve solo públicas y activas (para un admin, también las privadas).
  const { data, isLoading, isFetching, error, refetch } = useGetListsQuery({
    page,
    limit: PAGE_SIZE,
    search: search || undefined,
  });

  const renderContent = () => {
    if (isLoading) {
      return (
        <div className={LIST_GRID_CLASS}>
          <p role="status" className="sr-only">
            Cargando listas...
          </p>
          {Array.from({ length: 8 }, (_, index) => (
            <ListCardSkeleton key={index} />
          ))}
        </div>
      );
    }
    if (error || !data) {
      return (
        <ErrorState
          title="No se pudieron cargar las listas"
          message={getErrorMessage(error)}
          onRetry={refetch}
          retrying={isFetching}
        />
      );
    }
    if (data.data.length === 0) {
      return search ? (
        <EmptyState
          icon={<SearchIcon className="size-6" />}
          title={`No hay listas que se llamen "${search}".`}
          description="Probá con otra palabra."
          action={
            <button
              type="button"
              onClick={() => setText("")}
              className="text-sm text-gold underline"
            >
              Ver todas las listas
            </button>
          }
        />
      ) : (
        <EmptyState
          icon={<ListIcon className="size-6" />}
          title="Todavía no hay listas públicas."
          description='Armá la primera desde el detalle de cualquier título con "Agregar a lista".'
          action={
            <Link to="/titulos" className="text-sm text-gold underline">
              Ir al catálogo
            </Link>
          }
        />
      );
    }
    return (
      <>
        <p role="status" className="text-sm text-muted">
          {data.meta.total} {data.meta.total === 1 ? "lista" : "listas"}
          {search && ` con "${search}"`}
        </p>
        <div className={`${LIST_GRID_CLASS} transition-opacity ${isFetching ? "opacity-60" : ""}`}>
          {data.data.map((list) => (
            <ListCard
              key={list._id}
              list={list}
              onEdit={list.ownerId === session?.user.id ? () => setEditing(list) : undefined}
            />
          ))}
        </div>
        <Pagination page={data.meta.page} totalPages={data.meta.totalPages} onChange={goToPage} />
      </>
    );
  };

  return (
    <section className="flex flex-col gap-5">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="border-l-4 border-gold pl-3 text-2xl font-semibold">
            Listas de la comunidad
          </h1>
          <p className="mt-1 text-sm text-muted">
            Listas públicas creadas por los usuarios de CineBox
          </p>
        </div>
        {session && (
          <Button onClick={() => setCreating(true)} className="self-start sm:self-auto">
            + Crear mi lista
          </Button>
        )}
      </header>

      <form
        role="search"
        onSubmit={(event) => event.preventDefault()}
        className="relative max-w-md"
      >
        <label htmlFor="lists-search" className="sr-only">
          Buscar listas por nombre
        </label>
        <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
        <input
          id="lists-search"
          type="search"
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder="Buscar listas por nombre..."
          maxLength={LIST_NAME_MAX}
          autoComplete="off"
          className="w-full rounded-lg border border-border bg-surface-2 py-2 pr-3 pl-9 text-sm"
        />
      </form>

      {renderContent()}

      {creating && <ListFormModal onClose={() => setCreating(false)} />}
      {editing && <ListFormModal list={editing} onClose={() => setEditing(null)} />}
    </section>
  );
};
