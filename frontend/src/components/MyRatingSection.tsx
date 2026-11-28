// Bloque "Tu calificación" del detalle y de la página de temporada. Con sesión: los botones redondos
// (solo en el detalle, `withActions`) y "Tu nota" con la reseña. Sin sesión: la card "Iniciá sesión para
// calificar". La calificación propia sale de `mia` del resumen (RTK Query, misma entrada que el resto de la página).
import type { Ref } from "react";
import { useRatingSummary } from "../hooks/useRatingSummary";
import { getErrorMessage } from "../lib/api";
import { useSession } from "../lib/auth-client";
import { LoginToRate } from "./LoginToRate";
import { RatingActions } from "./RatingActions";
import { RatingEditor } from "./RatingEditor";
import { Card } from "./ui/Card";
import { ErrorState } from "./ui/ErrorState";
import { Skeleton } from "./ui/Skeleton";

interface MyRatingSectionProps {
  titleId: string;
  titleName: string;
  // null = la película o la serie completa
  season: number | null;
  active: boolean;
  heading: string;
  withActions?: boolean;
  // El título de la sección, enfocable: "Editar" en una reseña propia lleva hasta acá
  headingRef?: Ref<HTMLHeadingElement>;
}

export const MyRatingSection = ({
  titleId,
  titleName,
  season,
  active,
  heading,
  withActions = false,
  headingRef,
}: MyRatingSectionProps) => {
  const { data: session, isPending: sessionPending } = useSession();
  const { data: summary, isFetching, error, refetch } = useRatingSummary(titleId, season);

  const renderContent = () => {
    if (sessionPending) return <Skeleton className="h-48 w-full rounded-xl" />;
    if (!session) return <LoginToRate />;
    // Solo un admin llega a ver un título inactivo; el backend no deja calificarlo.
    if (!active)
      return (
        <p className="text-sm text-muted">Este título está dado de baja: no se puede calificar.</p>
      );
    if (error) {
      return (
        <ErrorState
          title="No se pudo cargar tu calificación"
          message={getErrorMessage(error)}
          onRetry={refetch}
          retrying={isFetching}
        />
      );
    }
    if (!summary) return <Skeleton className="h-48 w-full rounded-xl" />;
    return (
      <Card className="flex flex-col gap-6">
        {withActions && (
          <RatingActions
            titleId={titleId}
            titleName={titleName}
            season={season}
            mine={summary.mia}
          />
        )}
        {/* key por temporada: al cambiar de temporada el formulario arranca de cero. */}
        <RatingEditor
          key={season ?? "completa"}
          titleId={titleId}
          titleName={titleName}
          season={season}
          mine={summary.mia}
        />
      </Card>
    );
  };

  return (
    <section aria-labelledby="tu-calificacion" className="flex flex-col gap-4">
      <h2
        id="tu-calificacion"
        ref={headingRef}
        tabIndex={-1}
        className="scroll-mt-24 border-l-4 border-gold pl-3 text-xl font-semibold outline-none"
      >
        {heading}
      </h2>
      {renderContent()}
    </section>
  );
};
