// Un título del carrusel grande: imagen de fondo con degradé y, encima, saludo (con sesión), tipo · año · puntaje ·
// género, título, sinopsis en 3 líneas y los botones. Lo que venga en null no se muestra.
import { useState } from "react";
import { Link } from "react-router";
import { useSession } from "../lib/auth-client";
import { getFirstAndLastName } from "../lib/names";
import { GENRE_LABELS, TYPE_LABELS } from "../lib/titles";
import type { HomeCard } from "../types/home";
import { HeroWatchlistButton } from "./HeroWatchlistButton";
import { buttonClasses } from "./ui/button-classes";

interface HeroSlideProps {
  card: HomeCard;
  // Ruta a la que vuelve el "Volver" del detalle
  from: string;
  // El que se está viendo
  active: boolean;
  first: boolean;
}

export const HeroSlide = ({ card, from, active, first }: HeroSlideProps) => {
  const { data: session } = useSession();
  const [failed, setFailed] = useState(false);
  const image = card.backdropUrl ?? card.posterUrl;
  const name = session ? getFirstAndLastName(session.user).firstName : "";

  const facts = [
    card.year !== null && <span key="year">{card.year}</span>,
    card.tmdbRating !== null && (
      <span key="rating" className="font-semibold text-text">
        <span aria-hidden="true" className="text-gold">
          ★{" "}
        </span>
        {card.tmdbRating.toFixed(1)}
        <span className="sr-only"> de 10</span>
      </span>
    ),
    card.genre && <span key="genre">{GENRE_LABELS[card.genre]}</span>,
  ].filter(Boolean);

  return (
    <article className="relative size-full overflow-hidden bg-surface">
      {image && !failed && (
        // Decorativa: el título está en texto.
        <img
          src={image}
          alt=""
          loading={first ? "eager" : "lazy"}
          onError={() => setFailed(true)}
          className="absolute inset-0 size-full object-cover object-[center_20%]"
        />
      )}
      {/* Dos degradés: de abajo hacia arriba siempre y, en pantallas anchas, otro desde la izquierda. */}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-linear-to-t from-bg via-bg/55 to-transparent"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 hidden bg-linear-to-r from-bg/70 via-bg/20 to-transparent md:block"
      />

      <div className="absolute inset-x-0 bottom-0 mx-auto w-full max-w-7xl px-4 pb-12 sm:px-6 md:px-20 md:pb-16">
        <div className="flex max-w-2xl flex-col items-start gap-2 md:gap-3">
          {name && <p className="text-sm text-text/80 md:text-base">Hola, {name}</p>}
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-text/80">
            <span className="rounded bg-white/15 px-2 py-0.5 text-xs font-semibold text-text uppercase">
              {TYPE_LABELS[card.type]}
            </span>
            {facts.map((fact, index) => (
              <span key={index} className="flex items-center gap-x-2">
                <span aria-hidden="true">•</span>
                {fact}
              </span>
            ))}
          </p>
          <h2 className="line-clamp-3 text-3xl font-bold text-balance md:line-clamp-2 md:text-5xl">
            {card.title}
          </h2>
          {card.overview && (
            <p className="line-clamp-3 text-sm text-text/80 md:text-base">{card.overview}</p>
          )}
          <div className="mt-2 flex flex-wrap gap-3">
            <Link
              to={`/titulos/${card.id}`}
              state={{ from }}
              aria-label={`Ver detalles de ${card.title}`}
              className={buttonClasses("primary", "md", "sm:px-6 sm:py-2.5")}
            >
              Ver detalles
            </Link>
            <HeroWatchlistButton titleId={card.id} titleName={card.title} active={active} />
          </div>
        </div>
      </div>
    </article>
  );
};
