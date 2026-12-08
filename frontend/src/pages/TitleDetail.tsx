// Page: ruta pública "/titulos/:id". Estilo Glynbox:
//   1. Una sola card con el backdrop de fondo: póster a la izquierda y, a la derecha, título y original,
//      ★ puntaje de referencia (0 a 10) · duración (películas) o "N temporadas · N ep." (series) · año · tipo, géneros, Sinopsis y Datos
//      (pares etiqueta / valor: dirección o creadores, estreno, duración y cuántos la vieron en CineBox).
//      En celular, una columna: póster arriba centrado y el resto abajo.
//   2. Solo series: sección "Temporadas" con los chips T1…Tn (llevan a /titulos/:id/temporada/:n).
//   3. Tu calificación (botones redondos + "Tu nota" con la reseña; sin sesión, "Iniciá sesión para calificar").
//      En series es la serie completa: cada temporada se califica en su página.
//   4. Reparto (avatares con scroll horizontal).  5. Dónde verla en Argentina.
//   6. Calificaciones de la comunidad (promedio, distribución y reseñas).
import { skipToken } from "@reduxjs/toolkit/query";
import { useRef, type ReactNode } from "react";
import { useLocation, useNavigate, useParams } from "react-router";
import { CommunityRatings } from "../components/CommunityRatings";
import { CopyId } from "../components/CopyId";
import { MyRatingSection } from "../components/MyRatingSection";
import { SeasonChips } from "../components/SeasonChips";
import { Avatar } from "../components/ui/Avatar";
import { Card } from "../components/ui/Card";
import { Carousel } from "../components/ui/Carousel";
import { Chip } from "../components/ui/Chip";
import { ErrorState } from "../components/ui/ErrorState";
import { ExternalLinkIcon, EyeIcon } from "../components/ui/icons";
import { Poster } from "../components/ui/Poster";
import { SectionTitle } from "../components/ui/SectionTitle";
import { Skeleton } from "../components/ui/Skeleton";
import { useGoBack } from "../hooks/useGoBack";
import { useRatingSummary } from "../hooks/useRatingSummary";
import { getErrorMessage, getErrorStatus } from "../lib/api";
import { formatDate, formatDuration, formatYear } from "../lib/format";
import { seasonsSummary } from "../lib/ratings";
import { GENRE_LABELS, TYPE_LABELS } from "../lib/titles";
import { useGetTitleByIdQuery } from "../store/api";
import type { RatingView } from "../types/rating";
import type { Provider, Title } from "../types/title";
import { NotFound } from "./NotFound";

const CAST_LIMIT = 15;

// Esqueleto con la misma forma que la card (póster a la izquierda, datos a la derecha).
const TitleDetailSkeleton = () => (
  <div className="flex flex-col gap-6">
    <p role="status" className="sr-only">
      Cargando título...
    </p>
    <div className="grid gap-6 rounded-xl border border-border bg-surface p-4 sm:p-6 md:grid-cols-[14rem_1fr]">
      <Skeleton className="aspect-[2/3] w-40 max-w-56 justify-self-center rounded-[10px] md:w-full" />
      <div className="flex flex-col gap-3">
        <Skeleton className="h-9 w-2/3" />
        <Skeleton className="h-4 w-1/3" />
        <Skeleton className="h-6 w-1/2" />
        <Skeleton className="mt-4 h-20 w-full" />
        <Skeleton className="h-12 w-full" />
      </div>
    </div>
    <Skeleton className="h-40 w-full rounded-xl" />
  </div>
);

// Duración en el hero: en películas, la duración; en series, "N temporadas · N ep.".
const lengthLabel = (title: Title): string | undefined => {
  if (title.type === "series")
    return title.seasons.length > 0 ? seasonsSummary(title.seasons) : undefined;
  return title.runtimeMinutes ? formatDuration(title.runtimeMinutes) : undefined;
};

// A dónde lleva el ícono de una plataforma (DF75): al watchLink del título (la página de "dónde ver" para Argentina, desde
// donde cada plataforma lleva directo al título) o, si no hay, a la home de la plataforma. Sin ninguno, null: sin link.
const providerHref = (title: Title, provider: Provider): string | null =>
  title.watchLink || provider.homepage || null;

const ProviderLogo = ({ provider, href }: { provider: Provider; href: string | null }) => {
  const content = (
    <>
      <span className="relative">
        {provider.logoUrl ? (
          <img
            src={provider.logoUrl}
            alt=""
            loading="lazy"
            decoding="async"
            className="size-14 rounded-xl border border-border object-cover transition-colors group-hover:border-gold"
          />
        ) : (
          // Sin logo: la inicial, para que la grilla no quede despareja.
          <span
            aria-hidden="true"
            className="flex size-14 items-center justify-center rounded-xl border border-border bg-surface-2 text-lg font-semibold text-muted transition-colors group-hover:border-gold"
          >
            {provider.name.charAt(0)}
          </span>
        )}
        {href && (
          // Marca de que abre otra página: chiquita y en la esquina, para no ensuciar el logo.
          <span
            aria-hidden="true"
            className="absolute -right-1 -bottom-1 flex size-5 items-center justify-center rounded-full border border-border bg-surface text-gold"
          >
            <ExternalLinkIcon className="size-3" />
          </span>
        )}
      </span>
      <span
        className={`line-clamp-2 text-xs text-text ${href ? "transition-colors group-hover:text-gold" : ""}`}
      >
        {provider.name}
      </span>
    </>
  );
  const layout = "flex w-20 flex-col items-center gap-1 text-center";
  return (
    <li>
      {href ? (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Ver en ${provider.name}`}
          title={`Ver en ${provider.name}`}
          className={`group rounded-xl ${layout}`}
        >
          {content}
        </a>
      ) : (
        <div className={layout}>{content}</div>
      )}
    </li>
  );
};

// "en" → "Inglés" (nombre del idioma en español). Un código que el navegador no conoce se muestra tal cual.
const languageNames = new Intl.DisplayNames(["es"], { type: "language" });
const languageName = (code: string): string => {
  try {
    const name = languageNames.of(code) ?? code;
    return name.charAt(0).toLocaleUpperCase("es") + name.slice(1);
  } catch {
    return code;
  }
};

// Un par etiqueta / valor de "Datos" (lista simple, sin card).
const Fact = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="flex flex-col gap-0.5">
    <dt className="text-xs text-muted">{label}</dt>
    <dd className="text-sm font-medium">{children}</dd>
  </div>
);

// Título de sección dentro de la card (barra dorada a la izquierda, un poco más chico que SectionTitle).
const CardHeading = ({ id, children }: { id: string; children: ReactNode }) => (
  <h2 id={id} className="border-l-4 border-gold pl-3 text-lg font-semibold">
    {children}
  </h2>
);

// "👁 N la vieron": sale del resumen de calificaciones (misma entrada de caché que el resto de la página).
const WatchedInCineBox = ({ titleId }: { titleId: string }) => {
  const { data, isLoading, isError } = useRatingSummary(titleId, null);
  if (isLoading) return <Skeleton className="h-4 w-24" />;
  if (isError || !data) return <span className="text-muted">—</span>;
  return (
    <span className="inline-flex items-center gap-1.5">
      <EyeIcon className="size-4 text-gold" />
      {data.watchedCount.toLocaleString("es-AR")} la {data.watchedCount === 1 ? "vio" : "vieron"}
    </span>
  );
};

export const TitleDetail = () => {
  const { id } = useParams<{ id: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const myRatingRef = useRef<HTMLHeadingElement>(null);
  // "Volver" = atrás en el historial, así la lista queda como estaba. Sin historial: a `from` (la lista de origen
  // que mandan las tarjetas) o al catálogo.
  const goBack = useGoBack((location.state as { from?: string } | null)?.from ?? "/titulos");
  const backLink = (
    <button
      type="button"
      onClick={goBack}
      className="self-start text-sm text-muted underline hover:text-text"
    >
      ← Volver
    </button>
  );

  // Cada id es una entrada distinta en la caché. skipToken = no pedir nada si no hay id.
  const {
    data: title,
    isLoading,
    isFetching,
    error,
    refetch,
  } = useGetTitleByIdQuery(id ?? skipToken);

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
  const length = lengthLabel(title);
  const countries = title.originCountries ?? [];
  const networks = title.networks ?? [];

  // "Editar" en una reseña propia: la de una temporada se edita en su página; la de la película o la serie
  // completa, en "Tu calificación" de acá.
  const handleEdit = (review: RatingView) => {
    if (review.season !== null) {
      navigate(`/titulos/${title._id}/temporada/${review.season}`);
      return;
    }
    myRatingRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    myRatingRef.current?.focus({ preventScroll: true });
  };

  return (
    <article className="flex flex-col gap-8">
      {backLink}

      {/* 1. La card del título: el backdrop de fondo con un degradado oscuro para que el texto se lea. */}
      <section
        aria-labelledby="titulo-principal"
        className="relative overflow-hidden rounded-xl border border-border bg-surface"
      >
        {title.backdropUrl && (
          <>
            <img
              src={title.backdropUrl}
              alt=""
              loading="lazy"
              decoding="async"
              className="absolute inset-0 size-full object-cover object-top opacity-35"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-b from-bg/50 via-bg/85 to-bg md:bg-gradient-to-r md:from-bg/70 md:via-bg/85 md:to-bg/95"
            />
          </>
        )}
        <div className="relative grid gap-6 p-4 sm:p-6 md:grid-cols-[14rem_1fr] md:p-8">
          <Poster
            title={title.title}
            src={title.posterUrl}
            placeholder={TYPE_LABELS[title.type]}
            badge={isSeries ? "SERIE" : undefined}
            className="w-40 self-start justify-self-center sm:w-48 md:w-full"
          />
          <div className="flex min-w-0 flex-col gap-6">
            <div className="flex flex-col items-center gap-3 text-center md:items-start md:text-left">
              {/* Solo un admin recibe un título inactivo (para el resto es 404): se avisa que no es público. */}
              {!title.active && (
                <p
                  role="status"
                  className="rounded bg-amber-500/15 px-2 py-0.5 text-sm font-medium text-amber-300"
                >
                  Inactivo: no aparece en el catálogo público
                </p>
              )}
              <div>
                <h1 id="titulo-principal" className="text-3xl font-bold tracking-tight">
                  {title.title}
                </h1>
                {showOriginal && <p className="text-muted">{title.originalTitle}</p>}
              </div>
              <p className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-sm md:justify-start">
                {title.tmdbRating !== undefined && (
                  <span className="flex items-center gap-1 font-semibold text-gold">
                    <span aria-hidden="true">★</span>
                    {title.tmdbRating.toFixed(1)}
                    <span className="text-xs font-normal text-muted">
                      <span aria-hidden="true">/ 10</span>
                      <span className="sr-only">de 10</span>
                    </span>
                  </span>
                )}
                {[
                  length,
                  title.releaseDate && String(formatYear(title.releaseDate)),
                  TYPE_LABELS[title.type],
                ]
                  .filter(Boolean)
                  .map((part) => (
                    <span
                      key={part}
                      className="text-text before:mr-2 before:text-muted before:content-['·'] first:before:hidden"
                    >
                      {part}
                    </span>
                  ))}
              </p>
              {title.genres.length > 0 && (
                <div className="flex flex-wrap justify-center gap-2 md:justify-start">
                  {title.genres.map((genre) => (
                    <Chip key={genre}>{GENRE_LABELS[genre]}</Chip>
                  ))}
                </div>
              )}
            </div>

            <section aria-labelledby="sinopsis" className="flex flex-col gap-2">
              <CardHeading id="sinopsis">Sinopsis</CardHeading>
              <p className="max-w-3xl text-text">
                {title.overview || "Este título no tiene sinopsis."}
              </p>
            </section>

            <section aria-labelledby="datos" className="flex flex-col gap-3">
              <CardHeading id="datos">Datos</CardHeading>
              <dl className="grid grid-cols-2 gap-x-6 gap-y-3 lg:grid-cols-4">
                <Fact label={isSeries ? "Creadores" : "Dirección"}>
                  {title.directors.join(", ") || "—"}
                </Fact>
                <Fact label={isSeries ? "Primer episodio" : "Estreno"}>
                  {title.releaseDate ? formatDate(title.releaseDate) : "—"}
                </Fact>
                {/* En series, runtimeMinutes es el promedio por episodio que da TMDB. */}
                <Fact label={isSeries ? "Duración promedio por episodio" : "Duración"}>
                  {title.runtimeMinutes
                    ? formatDuration(title.runtimeMinutes)
                    : isSeries
                      ? "Sin datos"
                      : "—"}
                </Fact>
                {/* Idioma, país y cadena: si falta el dato, el par no se muestra. */}
                {title.originalLanguage && (
                  <Fact label="Idioma original">{languageName(title.originalLanguage)}</Fact>
                )}
                {countries.length > 0 && (
                  <Fact label={countries.length === 1 ? "País" : "Países"}>
                    {countries.join(", ")}
                  </Fact>
                )}
                {isSeries && networks.length > 0 && (
                  <Fact label={networks.length === 1 ? "Cadena" : "Cadenas"}>
                    {networks.join(", ")}
                  </Fact>
                )}
                <Fact label="En CineBox">
                  <WatchedInCineBox titleId={title._id} />
                </Fact>
              </dl>
            </section>
          </div>
        </div>
      </section>

      {/* 2. Solo series: cada chip lleva a la página de esa temporada. */}
      {isSeries && title.seasons.length > 0 && (
        <section aria-labelledby="temporadas" className="flex flex-col gap-3">
          <SectionTitle id="temporadas" title="Temporadas" />
          <SeasonChips titleId={title._id} seasons={title.seasons} />
        </section>
      )}

      {/* 3. Tu calificación (la película o la serie completa).
          key: al pasar de un título a otro no se arrastra una reseña a medio escribir. Las keys de los hermanos
          tienen que ser distintas entre sí (con la misma key React no sabe cuál es cuál y deja bloques viejos). */}
      <MyRatingSection
        key={`mia-${title._id}`}
        titleId={title._id}
        titleName={title.title}
        season={null}
        active={title.active}
        heading={isSeries ? "Tu calificación de la serie" : "Tu calificación"}
        withActions
        headingRef={myRatingRef}
      />

      {/* 4. Reparto: avatares con la foto de TMDB (o la inicial). */}
      {cast.length > 0 && (
        <section aria-labelledby="reparto" className="flex flex-col gap-3">
          <SectionTitle id="reparto" title="Reparto" />
          <Carousel label="Reparto" itemClassName="w-24">
            {cast.map((member) => (
              <div
                key={`${member.name}-${member.character ?? ""}`}
                className="flex flex-col items-center gap-1.5 text-center"
              >
                {/* Foto de TMDB; si no hay o no carga, Avatar muestra la inicial. */}
                <Avatar name={member.name} image={member.profileUrl} size="lg" />
                <p className="line-clamp-2 text-xs font-medium">{member.name}</p>
                {member.character && (
                  <p className="line-clamp-2 text-xs text-muted">{member.character}</p>
                )}
              </div>
            ))}
          </Carousel>
        </section>
      )}

      {/* 5. Dónde verla */}
      <section aria-labelledby="donde-verla" className="flex flex-col gap-3">
        <SectionTitle id="donde-verla" title="Dónde verla en Argentina" />
        {title.providersAR.length > 0 ? (
          <Card>
            <ul className="flex flex-wrap gap-4">
              {title.providersAR.map((provider) => (
                <ProviderLogo
                  key={provider.name}
                  provider={provider}
                  href={providerHref(title, provider)}
                />
              ))}
            </ul>
            <p className="mt-3 text-xs text-muted">Plataformas de streaming con suscripción.</p>
            {/* Solo si algún ícono es un link: sin watchLink ni homepage no hay nada que tocar. */}
            {title.providersAR.some((provider) => providerHref(title, provider)) && (
              <p className="mt-1 text-xs text-muted">
                Tocá una plataforma para ver dónde está disponible
              </p>
            )}
          </Card>
        ) : (
          <p className="text-sm text-muted">
            No tenemos datos de plataformas de streaming en Argentina para este título.
          </p>
        )}
      </section>

      {/* 6. Comunidad: resumen de la película o la serie completa y reseñas de todas las temporadas. */}
      <CommunityRatings
        key={`comunidad-${title._id}`}
        titleId={title._id}
        isSeries={isSeries}
        season={null}
        title="Calificaciones de la comunidad"
        reviewsTitle="Reseñas"
        onEdit={handleEdit}
      />

      <CopyId id={title._id} />
    </article>
  );
};
