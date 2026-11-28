// Page: ruta pública "/titulos/:id/temporada/:n" (solo series). Breadcrumb Volver / título / Temporada N, chips
// T1…Tn con la actual en dorado, póster de la serie con los datos de la temporada (estreno y episodios, de
// `seasons`), "Tu nota" + reseña de esa temporada (season = n), resumen de la comunidad de la temporada y sus
// reseñas. Sin episodios. Una película, una temporada que no existe o un :n inválido → 404 de la app.
import { skipToken } from "@reduxjs/toolkit/query";
import { useRef } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { CommunityRatings } from "../components/CommunityRatings";
import { MyRatingSection } from "../components/MyRatingSection";
import { SeasonChips } from "../components/SeasonChips";
import { ErrorState } from "../components/ui/ErrorState";
import { Poster } from "../components/ui/Poster";
import { Skeleton } from "../components/ui/Skeleton";
import { getErrorMessage, getErrorStatus } from "../lib/api";
import { formatDate } from "../lib/format";
import { plural, seasonLabel } from "../lib/ratings";
import { useGetTitleByIdQuery } from "../store/api";
import { NotFound } from "./NotFound";

const SeasonSkeleton = () => (
  <div className="flex flex-col gap-6">
    <p role="status" className="sr-only">
      Cargando temporada...
    </p>
    <Skeleton className="h-8 w-full rounded-full" />
    <div className="flex gap-4">
      <Skeleton className="aspect-[2/3] w-28 rounded-[10px]" />
      <div className="flex flex-1 flex-col gap-3">
        <Skeleton className="h-8 w-1/2" />
        <Skeleton className="h-4 w-1/3" />
      </div>
    </div>
    <Skeleton className="h-48 w-full rounded-xl" />
  </div>
);

export const TitleSeason = () => {
  const { id, n } = useParams<{ id: string; n: string }>();
  const navigate = useNavigate();
  const myRatingRef = useRef<HTMLHeadingElement>(null);
  const {
    data: title,
    isLoading,
    isFetching,
    error,
    refetch,
  } = useGetTitleByIdQuery(id ?? skipToken);

  // "Volver" = atrás en el historial si se llegó navegando; si se entró directo (link compartido), al detalle.
  // React Router guarda en history.state.idx la posición dentro de la app.
  const canGoBack = ((window.history.state as { idx?: number } | null)?.idx ?? 0) > 0;
  const goBack = () => (canGoBack ? navigate(-1) : navigate(`/titulos/${id}`));
  const backButton = (
    <button type="button" onClick={goBack} className="text-muted underline hover:text-text">
      ← Volver
    </button>
  );

  if (isLoading) {
    return (
      <section className="flex flex-col gap-4">
        <div className="text-sm">{backButton}</div>
        <SeasonSkeleton />
      </section>
    );
  }

  const status = getErrorStatus(error);
  if (status === 404 || status === 400) return <NotFound />;

  if (error || !title) {
    return (
      <section className="flex flex-col gap-4">
        <div className="text-sm">{backButton}</div>
        <ErrorState
          title="No se pudo cargar la temporada"
          message={getErrorMessage(error)}
          onRetry={refetch}
          retrying={isFetching}
        />
      </section>
    );
  }

  // :n tiene que ser un entero que exista en la serie ("1", no "01" ni "1.5").
  const number = /^\d+$/.test(n ?? "") ? Number(n) : NaN;
  const season =
    title.type === "series" ? title.seasons.find((item) => item.number === number) : undefined;
  if (!season) return <NotFound />;

  const label = seasonLabel(season.number);
  const showName = season.name && season.name !== label;
  const details = [
    season.airDate && `Estreno: ${formatDate(season.airDate)}`,
    season.episodeCount !== undefined && plural(season.episodeCount, "episodio", "episodios"),
  ].filter(Boolean);

  const scrollToMyRating = () => {
    myRatingRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    myRatingRef.current?.focus({ preventScroll: true });
  };

  return (
    <article className="flex flex-col gap-8">
      <nav aria-label="Ruta de navegación" className="text-sm">
        <ol className="flex flex-wrap items-center gap-x-2 gap-y-1 text-muted">
          <li>{backButton}</li>
          <li aria-hidden="true">/</li>
          <li>
            <Link to={`/titulos/${title._id}`} className="hover:text-gold hover:underline">
              {title.title}
            </Link>
          </li>
          <li aria-hidden="true">/</li>
          <li aria-current="page" className="font-medium text-text">
            {label}
          </li>
        </ol>
      </nav>

      <SeasonChips titleId={title._id} seasons={title.seasons} active={season.number} />

      <header className="flex items-start gap-4 sm:gap-6">
        <Poster
          title={title.title}
          src={title.posterUrl}
          placeholder="Serie"
          badge={`T${season.number}`}
          className="w-28 shrink-0 sm:w-40"
        />
        <div className="flex flex-col gap-2">
          <p className="text-sm text-muted">{title.title}</p>
          <h1 className="text-3xl font-bold tracking-tight">{label}</h1>
          {showName && <p className="text-text">{season.name}</p>}
          {details.length > 0 ? (
            <p className="text-sm text-text">{details.join(" · ")}</p>
          ) : (
            <p className="text-sm text-muted">Sin datos de estreno ni episodios.</p>
          )}
        </div>
      </header>

      {/* Todo lo que depende de la temporada va en UN contenedor con UNA key: al cambiar de chip (misma ruta,
          mismo componente) React desmonta el bloque de la temporada anterior y monta el nuevo, con el
          formulario de cero. Antes "Tu nota" y la comunidad eran hermanos con la MISMA key: React no puede
          distinguir hermanos con keys repetidas y dejaba bloques viejos apilados (T1, T2, T1...). */}
      <div key={`${title._id}-${season.number}`} className="flex flex-col gap-8">
        <MyRatingSection
          titleId={title._id}
          titleName={title.title}
          season={season.number}
          active={title.active}
          heading={`Tu nota de la ${label.toLowerCase()}`}
          headingRef={myRatingRef}
        />

        <CommunityRatings
          titleId={title._id}
          isSeries
          season={season.number}
          title="Calificaciones de la temporada"
          reviewsTitle="Reseñas de esta temporada"
          onEdit={scrollToMyRating}
        />
      </div>
    </article>
  );
};
