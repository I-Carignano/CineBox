// Reseñas públicas de un título (GET /calificaciones?titleId=), de la más nueva a la más vieja, paginadas de a 5.
// Sin season trae las de todas las temporadas (cada una dice de cuál es); con season, solo las de esa temporada.
// En las propias aparecen "Editar" (quien la usa decide adónde lleva) y "Borrar" (confirmación roja: el dueño
// borra para siempre).
// La página es estado local: quien la usa le pone key={titleId} para que arranque en la 1 al cambiar de título.
import { useState } from "react";
import { useToast } from "../hooks/useToast";
import { getErrorMessage } from "../lib/api";
import { seasonLabel } from "../lib/ratings";
import { useDeleteRatingMutation, useGetReviewsQuery } from "../store/api";
import type { RatingView } from "../types/rating";
import { ConfirmDialog } from "./ConfirmDialog";
import { Pagination } from "./Pagination";
import { ReviewCard } from "./ReviewCard";
import { EmptyState } from "./ui/EmptyState";
import { ErrorState } from "./ui/ErrorState";
import { Skeleton } from "./ui/Skeleton";

const PAGE_SIZE = 5;

interface ReviewListProps {
  titleId: string;
  isSeries: boolean;
  // Solo las de esa temporada (página de temporada)
  season?: number;
  // id del usuario logueado (undefined sin sesión): para saber cuáles son propias
  currentUserId?: string;
  onEdit: (review: RatingView) => void;
}

const actionClass = "rounded border px-2 py-1 text-xs whitespace-nowrap";

export const ReviewList = ({
  titleId,
  isSeries,
  season,
  currentUserId,
  onEdit,
}: ReviewListProps) => {
  const { showToast } = useToast();
  const [page, setPage] = useState(1);
  const { data, isLoading, isFetching, error, refetch } = useGetReviewsQuery({
    titleId,
    season,
    page,
    limit: PAGE_SIZE,
  });
  const [deleteRating, { isLoading: isDeleting }] = useDeleteRatingMutation();
  const [deleting, setDeleting] = useState<RatingView | null>(null);

  const handleDelete = async () => {
    if (!deleting) return;
    try {
      await deleteRating({ id: deleting._id }).unwrap();
      // Si era la única de la página (y no la primera), volver a la anterior para no quedar en una vacía.
      if (data?.data.length === 1 && page > 1) setPage(page - 1);
      showToast("Borraste tu reseña.");
    } catch (err) {
      showToast(`No se pudo borrar la reseña: ${getErrorMessage(err)}`, "error");
    } finally {
      setDeleting(null);
    }
  };

  if (isLoading) {
    return (
      <div className="flex flex-col gap-3">
        <p role="status" className="sr-only">
          Cargando reseñas...
        </p>
        {Array.from({ length: 2 }, (_, index) => (
          <Skeleton key={index} className="h-28 w-full rounded-xl" />
        ))}
      </div>
    );
  }

  if (error || !data) {
    return (
      <ErrorState
        title="No se pudieron cargar las reseñas"
        message={getErrorMessage(error)}
        onRetry={refetch}
        retrying={isFetching}
      />
    );
  }

  if (data.meta.total === 0) {
    return (
      <EmptyState
        title="Todavía no hay reseñas. ¡Sé el primero!"
        description={
          season === undefined
            ? "Las reseñas que escriban los usuarios en “Tu calificación” aparecen acá."
            : "Las reseñas de esta temporada aparecen acá."
        }
      />
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted">
        {data.meta.total} {data.meta.total === 1 ? "reseña" : "reseñas"}
      </p>
      <ul className={`flex flex-col gap-3 transition-opacity ${isFetching ? "opacity-60" : ""}`}>
        {data.data.map((review) => {
          const own = !!currentUserId && review.userId === currentUserId;
          return (
            <li key={review._id}>
              <ReviewCard
                review={review}
                actions={
                  own && (
                    <>
                      <button
                        type="button"
                        onClick={() => onEdit(review)}
                        className={`${actionClass} border-border hover:bg-surface-2`}
                      >
                        Editar
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleting(review)}
                        className={`${actionClass} border-danger/60 text-red-400 hover:bg-danger/10`}
                      >
                        Borrar
                      </button>
                    </>
                  )
                }
              />
            </li>
          );
        })}
      </ul>
      <Pagination page={data.meta.page} totalPages={data.meta.totalPages} onChange={setPage} />

      {deleting && (
        <ConfirmDialog
          title="Borrar tu reseña"
          message="Se borra para siempre tu calificación completa (puntaje, reseña y marcas). No se puede deshacer."
          summary={[
            ...(isSeries ? [{ label: "Temporada", value: seasonLabel(deleting.season) }] : []),
            { label: "Reseña", value: <span className="line-clamp-2">{deleting.review}</span> },
          ]}
          confirmLabel="Borrar"
          busyLabel="Borrando..."
          danger
          busy={isDeleting}
          onConfirm={handleDelete}
          onCancel={() => setDeleting(null)}
        />
      )}
    </div>
  );
};
