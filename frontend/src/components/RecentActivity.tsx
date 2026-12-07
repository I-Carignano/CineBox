// "Actividad reciente" de la pestaña Perfil (F7, DF41): las últimas 5 calificaciones del usuario (GET /calificaciones/mias,
// que ya viene de la más nueva a la más vieja), en filas con el póster, qué hizo ("Calificó", "Reseñó", "Marcó como
// vista"...), hace cuánto y el puntaje. Sin actividad, un estado vacío que explica cómo empezar.
import { Link } from "react-router";
import { getErrorMessage } from "../lib/api";
import { formatDateTime, formatRelative } from "../lib/format";
import { activityLabel, formatScore, seasonLabel } from "../lib/ratings";
import { TYPE_LABELS } from "../lib/titles";
import { useGetMyRatingsQuery } from "../store/api";
import type { RatingView } from "../types/rating";
import { EmptyState } from "./ui/EmptyState";
import { ErrorState } from "./ui/ErrorState";
import { Poster } from "./ui/Poster";
import { Skeleton } from "./ui/Skeleton";

const RECENT_COUNT = 5;

interface RecentActivityProps {
  // Títulos vistos (del resumen): si hay, se ofrece "Ver todo lo que viste". undefined = el resumen todavía no llegó.
  watched?: number;
  onSeeAll: () => void;
}

const ActivityRow = ({ rating }: { rating: RatingView }) => {
  if (!rating.title) return null;
  const { title } = rating;
  return (
    <li>
      <Link
        to={`/titulos/${title._id}`}
        className="group flex items-center gap-4 rounded-xl p-2 transition hover:bg-surface"
      >
        <Poster
          title={title.title}
          src={title.posterUrl ?? undefined}
          placeholder={TYPE_LABELS[title.type]}
          className="w-14 shrink-0 rounded-md"
        />
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold group-hover:text-gold">{title.title}</p>
          <p className="text-sm text-muted">
            {activityLabel(rating)}
            {rating.season !== null && ` · ${seasonLabel(rating.season)}`}
            {" · "}
            <time dateTime={rating.updatedAt} title={formatDateTime(rating.updatedAt)}>
              {formatRelative(rating.updatedAt)}
            </time>
          </p>
        </div>
        {rating.score !== undefined && (
          <span className="shrink-0 rounded-lg border border-border bg-surface px-2.5 py-1 text-sm font-semibold">
            <span aria-hidden="true" className="text-gold">
              ★{" "}
            </span>
            {formatScore(rating.score)}
            <span className="sr-only"> de 5 estrellas</span>
          </span>
        )}
      </Link>
    </li>
  );
};

export const RecentActivity = ({ watched, onSeeAll }: RecentActivityProps) => {
  // refetchOnMountOrArgChange: son datos de quien está logueado (si cambia la cuenta, no se muestra la caché).
  const { data, isLoading, isFetching, error, refetch } = useGetMyRatingsQuery(
    { page: 1, limit: RECENT_COUNT },
    { refetchOnMountOrArgChange: true },
  );

  if (isLoading) {
    return (
      <div role="status" className="flex flex-col gap-3">
        <span className="sr-only">Cargando tu actividad reciente...</span>
        {Array.from({ length: RECENT_COUNT }, (_, index) => (
          <div key={index} className="flex items-center gap-4 p-2">
            <Skeleton className="aspect-[2/3] w-14 shrink-0" />
            <div className="flex flex-1 flex-col gap-2">
              <Skeleton className="h-4 w-2/3" />
              <Skeleton className="h-3 w-1/2" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (error || !data) {
    return (
      <ErrorState
        title="No se pudo cargar tu actividad"
        message={getErrorMessage(error)}
        onRetry={refetch}
        retrying={isFetching}
      />
    );
  }

  if (data.data.length === 0) {
    return (
      <EmptyState
        title="Todavía no tenés actividad"
        description="Calificá, marcá como vista o guardá para ver cualquier título del catálogo: aparece acá. Cada título que marcás como visto te acerca al próximo nivel."
        action={
          <Link to="/titulos" className="text-sm text-gold underline">
            Ir al catálogo
          </Link>
        }
      />
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <h2 className="border-l-4 border-gold pl-3 font-display text-xl font-semibold">
        Actividad reciente
      </h2>
      <ul className={`transition-opacity ${isFetching ? "opacity-60" : ""}`}>
        {data.data.map((rating) => (
          <ActivityRow key={rating._id} rating={rating} />
        ))}
      </ul>
      {!!watched && (
        <button
          type="button"
          onClick={onSeeAll}
          className="self-center rounded px-3 py-2 text-sm text-muted transition hover:text-gold"
        >
          Ver todo lo que viste <span aria-hidden="true">›</span>
        </button>
      )}
    </div>
  );
};
