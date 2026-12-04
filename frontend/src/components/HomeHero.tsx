// Carrusel grande del inicio (F9, DF46): tendencias de TMDB de hoy o de la semana, una por pantalla, con su fondo,
// datos y botón al detalle. Si TMDB falló, el backend manda las destacadas (meta.source "featured") y el
// encabezado lo dice. Sin nada para mostrar, no se dibuja.
import { useState } from "react";
import { Link } from "react-router";
import { getErrorMessage } from "../lib/api";
import { TYPE_LABELS } from "../lib/titles";
import { useGetTmdbTrendingQuery } from "../store/api";
import type { HomeCard, TrendingPeriod } from "../types/home";
import { HomeSection } from "./HomeSection";
import { buttonClasses } from "./ui/button-classes";
import { Carousel } from "./ui/Carousel";
import { Chip } from "./ui/Chip";
import { ErrorState } from "./ui/ErrorState";
import { Skeleton } from "./ui/Skeleton";

const SLIDES = 8;
const PERIODS: { value: TrendingPeriod; label: string }[] = [
  { value: "day", label: "Hoy" },
  { value: "week", label: "Esta semana" },
];
// Alto en celular, apaisado en pantallas más anchas.
const FRAME = "aspect-[4/5] w-full rounded-xl sm:aspect-video lg:aspect-[21/9]";

const Slide = ({ card, from, first }: { card: HomeCard; from: string; first: boolean }) => {
  const [failed, setFailed] = useState(false);
  const image = card.backdropUrl ?? card.posterUrl;

  return (
    <article className={`relative overflow-hidden border border-border bg-surface ${FRAME}`}>
      {image && !failed && (
        // Decorativa: el título está en texto.
        <img
          src={image}
          alt=""
          loading={first ? "eager" : "lazy"}
          onError={() => setFailed(true)}
          className="absolute inset-0 size-full object-cover"
        />
      )}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-linear-to-t from-bg via-bg/60 to-transparent"
      />
      <div className="absolute inset-x-0 bottom-0 flex flex-col items-start gap-2 p-4 sm:p-8 lg:max-w-2xl">
        <h3 className="line-clamp-2 text-2xl font-bold sm:text-4xl">{card.title}</h3>
        <p className="flex flex-wrap items-center gap-x-2 text-sm">
          {card.year !== null && (
            <>
              <span>{card.year}</span>
              <span aria-hidden="true">•</span>
            </>
          )}
          <span>{TYPE_LABELS[card.type]}</span>
          {card.tmdbRating !== null && (
            <>
              <span aria-hidden="true">•</span>
              <span className="font-semibold text-gold">
                <span aria-hidden="true">★</span> {card.tmdbRating.toFixed(1)}
                <span className="sr-only"> de 10</span>
              </span>
            </>
          )}
        </p>
        {card.overview && (
          <p className="hidden text-sm text-muted sm:line-clamp-2">{card.overview}</p>
        )}
        <Link
          to={`/titulos/${card.id}`}
          state={{ from }}
          aria-label={`Ver más sobre ${card.title}`}
          className={buttonClasses("primary", "md", "mt-1")}
        >
          Ver más
        </Link>
      </div>
    </article>
  );
};

interface HomeHeroProps {
  period: TrendingPeriod;
  onPeriodChange: (period: TrendingPeriod) => void;
  from: string;
}

export const HomeHero = ({ period, onPeriodChange, from }: HomeHeroProps) => {
  // currentData: lo del período elegido (al cambiar no se muestra lo del otro).
  const { currentData, error, isFetching, refetch } = useGetTmdbTrendingQuery({
    period,
    limit: SLIDES,
  });

  if (currentData && currentData.data.length === 0) return null;
  const heading = currentData?.meta.source === "featured" ? "Destacadas" : "Tendencias en TMDB";

  return (
    <HomeSection
      title={heading}
      controls={
        <div role="group" aria-label="Período de las tendencias" className="flex gap-2">
          {PERIODS.map((option) => (
            <Chip
              key={option.value}
              active={option.value === period}
              onClick={() => onPeriodChange(option.value)}
            >
              {option.label}
            </Chip>
          ))}
        </div>
      }
    >
      {currentData ? (
        // key: al cambiar de período, el carrusel arranca desde el principio.
        <Carousel key={period} label={heading} itemClassName="w-full" dots>
          {currentData.data.map((card, index) => (
            <Slide key={card.id} card={card} from={from} first={index === 0} />
          ))}
        </Carousel>
      ) : error ? (
        <ErrorState message={getErrorMessage(error)} onRetry={refetch} retrying={isFetching} />
      ) : (
        <>
          <p role="status" className="sr-only">
            Cargando tendencias...
          </p>
          <Skeleton className={FRAME} />
        </>
      )}
    </HomeSection>
  );
};
