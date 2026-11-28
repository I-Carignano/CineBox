// Page: ruta pública "/titulos/:id". Hero con el backdrop degradado, póster y datos; abajo elenco,
// temporadas (solo series) y dónde verla en Argentina. La sección #calificaciones queda vacía para F4.
import { skipToken } from "@reduxjs/toolkit/query";
import { Link, useLocation, useParams } from "react-router";
import { CopyId } from "../components/CopyId";
import { Card } from "../components/ui/Card";
import { Chip } from "../components/ui/Chip";
import { ErrorState } from "../components/ui/ErrorState";
import { Poster } from "../components/ui/Poster";
import { Skeleton } from "../components/ui/Skeleton";
import { getErrorMessage, getErrorStatus } from "../lib/api";
import { formatDate, formatDuration, formatYear } from "../lib/format";
import { GENRE_LABELS, TYPE_LABELS } from "../lib/titles";
import { useGetTitleByIdQuery } from "../store/api";
import type { Provider, Title } from "../types/title";
import { NotFound } from "./NotFound";

const CAST_LIMIT = 10;

// Esqueleto con la misma forma que el hero (póster a la izquierda, datos a la derecha).
const TitleDetailSkeleton = () => (
  <div className="flex flex-col gap-6">
    <p role="status" className="sr-only">
      Cargando título...
    </p>
    <div className="grid gap-6 rounded-xl border border-border bg-surface p-4 sm:p-6 md:grid-cols-[14rem_1fr]">
      <Skeleton className="aspect-[2/3] w-full max-w-56 rounded-[10px]" />
      <div className="flex flex-col gap-3">
        <Skeleton className="h-9 w-2/3" />
        <Skeleton className="h-4 w-1/3" />
        <Skeleton className="h-6 w-1/2" />
        <Skeleton className="mt-2 h-24 w-full" />
      </div>
    </div>
    <Skeleton className="h-32 w-full rounded-xl" />
  </div>
);

// "1999 · 2 h 19 min · Película". En series la duración es la media del episodio.
const metaLine = (title: Title): string =>
  [
    title.releaseDate && String(formatYear(title.releaseDate)),
    title.runtimeMinutes &&
      `${formatDuration(title.runtimeMinutes)}${title.type === "series" ? " por episodio" : ""}`,
    TYPE_LABELS[title.type],
  ]
    .filter(Boolean)
    .join(" · ");

const ProviderLogo = ({ provider }: { provider: Provider }) => (
  <li className="flex w-20 flex-col items-center gap-1 text-center">
    {provider.logoUrl ? (
      <img
        src={provider.logoUrl}
        alt=""
        loading="lazy"
        decoding="async"
        className="size-14 rounded-xl border border-border object-cover"
      />
    ) : (
      // Sin logo: la inicial, para que la grilla no quede despareja.
      <span
        aria-hidden="true"
        className="flex size-14 items-center justify-center rounded-xl border border-border bg-surface-2 text-lg font-semibold text-muted"
      >
        {provider.name.charAt(0)}
      </span>
    )}
    <span className="line-clamp-2 text-xs text-text">{provider.name}</span>
  </li>
);

export const TitleDetail = () => {
  const { id } = useParams<{ id: string }>();
  const location = useLocation();
  // "Volver" regresa a la lista de la que se vino (con sus filtros); si se entró directo, al catálogo.
  const from = (location.state as { from?: string } | null)?.from ?? "/titulos";
  const backLink = (
    <Link to={from} className="self-start text-sm text-muted underline hover:text-text">
      ← Volver
    </Link>
  );

  // Cada id es una entrada distinta en la caché. skipToken = no pedir nada si no hay id.
  const { data: title, isLoading, isFetching, error, refetch } = useGetTitleByIdQuery(id ?? skipToken);

  if (isLoading) {
    return (
      <section className="flex flex-col gap-4">
        {backLink}
        <TitleDetailSkeleton />
      </section>
    );
  }

  // 404 (no existe o está dado de baja: el backend solo se lo muestra al admin) o 400 (id mal formado):
  // para quien navega es una dirección que no existe.
  const status = getErrorStatus(error);
  if (status === 404 || status === 400) {
    return <NotFound />;
  }

  if (error || !title) {
    return (
      <section className="flex flex-col gap-4">
        {backLink}
        <ErrorState
          title="No se pudo cargar el título"
          message={getErrorMessage(error)}
          onRetry={refetch}
          retrying={isFetching}
        />
      </section>
    );
  }

  const isSeries = title.type === "series";
  const showOriginal = title.originalTitle && title.originalTitle !== title.title;
  const cast = title.cast.slice(0, CAST_LIMIT);

  return (
    <article className="flex flex-col gap-8">
      {backLink}

      {/* Hero: el backdrop de fondo con degradado hacia el negro para que el texto se lea. */}
      <header className="relative overflow-hidden rounded-xl border border-border bg-surface">
        {title.backdropUrl && (
          <>
            <img
              src={title.backdropUrl}
              alt=""
              loading="lazy"
              decoding="async"
              className="absolute inset-0 size-full object-cover object-top opacity-40"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-t from-bg via-bg/80 to-bg/20 md:bg-gradient-to-r"
            />
          </>
        )}
        <div className="relative grid gap-6 p-4 sm:p-6 md:grid-cols-[14rem_1fr] md:p-8">
          <Poster
            title={title.title}
            src={title.posterUrl}
            placeholder={TYPE_LABELS[title.type]}
            badge={isSeries ? "SERIE" : undefined}
            className="w-40 self-start sm:w-48 md:w-full"
          />
          <div className="flex flex-col gap-3">
            {/* Solo un admin recibe un título inactivo (para el resto es 404): se avisa que no es público. */}
            {!title.active && (
              <p
                role="status"
                className="self-start rounded bg-amber-500/15 px-2 py-0.5 text-sm font-medium text-amber-300"
              >
                Inactivo: no aparece en el catálogo público
              </p>
            )}
            <div>
              <h1 className="text-3xl font-bold tracking-tight">{title.title}</h1>
              {showOriginal && <p className="text-muted">{title.originalTitle}</p>}
            </div>
            <p className="text-sm text-text">{metaLine(title)}</p>

            {(title.genres.length > 0 || title.tmdbRating !== undefined) && (
              <div className="flex flex-wrap items-center gap-2">
                {title.tmdbRating !== undefined && (
                  <span className="mr-1 flex items-center gap-1 font-semibold text-gold">
                    <span aria-hidden="true">★</span>
                    {title.tmdbRating.toFixed(1)}
                    <span className="text-xs font-normal text-muted">
                      <span className="sr-only">de 10 </span>en TMDB
                    </span>
                  </span>
                )}
                {title.genres.map((genre) => (
                  <Chip key={genre}>{GENRE_LABELS[genre]}</Chip>
                ))}
              </div>
            )}

            <p className="max-w-3xl text-text">{title.overview || "Este título no tiene sinopsis."}</p>

            {title.directors.length > 0 && (
              <p className="text-sm">
                <span className="text-muted">{isSeries ? "Creadores" : "Dirección"}: </span>
                {title.directors.join(", ")}
              </p>
            )}
            {title.releaseDate && (
              <p className="text-sm">
                <span className="text-muted">{isSeries ? "Primer episodio" : "Estreno"}: </span>
                {formatDate(title.releaseDate)}
              </p>
            )}
          </div>
        </div>
      </header>

      {cast.length > 0 && (
        <section aria-labelledby="elenco" className="flex flex-col gap-3">
          <h2 id="elenco" className="border-l-4 border-gold pl-3 text-xl font-semibold">
            Elenco
          </h2>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {cast.map((member) => (
              <li
                key={`${member.name}-${member.character ?? ""}`}
                className="rounded-xl border border-border bg-surface p-3"
              >
                <p className="font-medium">{member.name}</p>
                {member.character && <p className="text-sm text-muted">{member.character}</p>}
              </li>
            ))}
          </ul>
        </section>
      )}

      {isSeries && title.seasons.length > 0 && (
        <section aria-labelledby="temporadas" className="flex flex-col gap-3">
          <h2 id="temporadas" className="border-l-4 border-gold pl-3 text-xl font-semibold">
            Temporadas
          </h2>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {title.seasons.map((season) => (
              <li key={season.number} className="rounded-xl border border-border bg-surface p-3">
                <p className="font-medium">{season.name || `Temporada ${season.number}`}</p>
                <p className="text-sm text-muted">
                  {[
                    season.episodeCount !== undefined &&
                      `${season.episodeCount} ${season.episodeCount === 1 ? "episodio" : "episodios"}`,
                    season.airDate && String(formatYear(season.airDate)),
                  ]
                    .filter(Boolean)
                    .join(" · ") || "Sin datos"}
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="donde-verla" className="flex flex-col gap-3">
        <h2 id="donde-verla" className="border-l-4 border-gold pl-3 text-xl font-semibold">
          Dónde verla en Argentina
        </h2>
        {title.providersAR.length > 0 ? (
          <Card>
            <ul className="flex flex-wrap gap-4">
              {title.providersAR.map((provider) => (
                <ProviderLogo key={provider.name} provider={provider} />
              ))}
            </ul>
            <p className="mt-3 text-xs text-muted">Plataformas de streaming con suscripción, según TMDB.</p>
          </Card>
        ) : (
          <p className="text-sm text-muted">
            No tenemos datos de plataformas de streaming en Argentina para este título.
          </p>
        )}
      </section>

      {/* F4: acá van las calificaciones. */}
      <section id="calificaciones" />

      <CopyId id={title._id} />
    </article>
  );
};
