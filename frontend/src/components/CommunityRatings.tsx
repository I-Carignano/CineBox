// "Calificaciones de la comunidad": resumen (promedio + distribución) del título o de la temporada y, debajo,
// las reseñas paginadas. Lo usan el detalle (season null: resumen de la película o serie completa y reseñas de
// todas las temporadas) y la página de temporada (season N: todo de esa temporada).
import { useRatingSummary } from "../hooks/useRatingSummary";
import { getErrorMessage } from "../lib/api";
import { useSession } from "../lib/auth-client";
import type { RatingView } from "../types/rating";
import { RatingSummaryCard } from "./RatingSummaryCard";
import { ReviewList } from "./ReviewList";
import { ErrorState } from "./ui/ErrorState";
import { SectionTitle } from "./ui/SectionTitle";
import { Skeleton } from "./ui/Skeleton";

interface CommunityRatingsProps {
  titleId: string;
  isSeries: boolean;
  season: number | null;
  title: string;
  reviewsTitle: string;
  onEdit: (review: RatingView) => void;
}

export const CommunityRatings = ({
  titleId,
  isSeries,
  season,
  title,
  reviewsTitle,
  onEdit,
}: CommunityRatingsProps) => {
  const { data: session } = useSession();
  const {
    data: summary,
    isLoading,
    isFetching,
    error,
    refetch,
  } = useRatingSummary(titleId, season);

  return (
    <section
      id="calificaciones"
      aria-labelledby="calificaciones-titulo"
      className="flex scroll-mt-24 flex-col gap-4"
    >
      <SectionTitle id="calificaciones-titulo" title={title} />
      {isLoading ? (
        <>
          <p role="status" className="sr-only">
            Cargando calificaciones...
          </p>
          <Skeleton className="h-56 w-full rounded-xl" />
        </>
      ) : error || !summary ? (
        <ErrorState
          title="No se pudo cargar el resumen de calificaciones"
          message={getErrorMessage(error)}
          onRetry={refetch}
          retrying={isFetching}
        />
      ) : (
        <div className={`transition-opacity ${isFetching ? "opacity-60" : ""}`}>
          <RatingSummaryCard summary={summary} />
        </div>
      )}

      <h3 className="text-lg font-semibold">{reviewsTitle}</h3>
      <ReviewList
        titleId={titleId}
        isSeries={isSeries}
        season={season ?? undefined}
        currentUserId={session?.user.id}
        onEdit={onEdit}
      />
    </section>
  );
};
