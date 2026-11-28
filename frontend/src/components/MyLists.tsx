// Pestaña "Mis listas" del perfil (F5): las listas propias, públicas y privadas (candado), en grilla de cards,
// con "Nueva lista" (modal; al crearla lleva a su detalle). La página viene de MyActivity (?pagina= en la URL).
import { useState } from "react";
import { getErrorMessage } from "../lib/api";
import { useGetMyListsQuery } from "../store/api";
import { LIST_GRID_CLASS, ListCard, ListCardSkeleton } from "./ListCard";
import { ListFormModal } from "./ListFormModal";
import { Pagination } from "./Pagination";
import { Button } from "./ui/Button";
import { EmptyState } from "./ui/EmptyState";
import { ErrorState } from "./ui/ErrorState";
import { ListIcon } from "./ui/icons";

const PAGE_SIZE = 12;

interface MyListsProps {
  page: number;
  onPageChange: (page: number) => void;
}

export const MyLists = ({ page, onPageChange }: MyListsProps) => {
  const [creating, setCreating] = useState(false);
  // refetchOnMountOrArgChange: son datos de quien está logueado (si cambia la cuenta, no se muestra la caché).
  const { data, isLoading, isFetching, error, refetch } = useGetMyListsQuery(
    { page, limit: PAGE_SIZE },
    { refetchOnMountOrArgChange: true },
  );

  const renderContent = () => {
    if (isLoading) {
      return (
        <div className={LIST_GRID_CLASS}>
          <p role="status" className="sr-only">
            Cargando tus listas...
          </p>
          {Array.from({ length: 4 }, (_, index) => (
            <ListCardSkeleton key={index} />
          ))}
        </div>
      );
    }
    if (error || !data) {
      return (
        <ErrorState
          title="No se pudieron cargar tus listas"
          message={getErrorMessage(error)}
          onRetry={refetch}
          retrying={isFetching}
        />
      );
    }
    if (data.data.length === 0) {
      return (
        <EmptyState
          icon={<ListIcon className="size-6" />}
          title="Todavía no armaste ninguna lista."
          description='Creá una acá o desde el detalle de un título con "Agregar a lista".'
        />
      );
    }
    return (
      <>
        <div className={`${LIST_GRID_CLASS} transition-opacity ${isFetching ? "opacity-60" : ""}`}>
          {data.data.map((list) => (
            <ListCard key={list._id} list={list} />
          ))}
        </div>
        <Pagination
          page={data.meta.page}
          totalPages={data.meta.totalPages}
          onChange={onPageChange}
        />
      </>
    );
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted">
          {data && data.meta.total > 0
            ? `${data.meta.total} ${data.meta.total === 1 ? "lista" : "listas"} (las privadas, con candado, solo las ves vos)`
            : "Tus listas públicas y privadas."}
        </p>
        <Button size="sm" onClick={() => setCreating(true)}>
          + Nueva lista
        </Button>
      </div>
      {renderContent()}
      {creating && <ListFormModal onClose={() => setCreating(false)} />}
    </div>
  );
};
