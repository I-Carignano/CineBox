// El título principal de ¿Qué veo hoy? (F10, DF55): imagen de fondo (o el póster), datos, sinopsis corta, "Ver
// detalle" y, con sesión, "Quiero verla" y "Ya la vi", que guardan con el mismo PUT de calificaciones que /deslizar.
import { useState } from "react";
import { Link } from "react-router";
import { useSwipeMarks } from "../hooks/useSwipeMarks";
import { useSession } from "../lib/auth-client";
import { formatDuration } from "../lib/format";
import { watchedChanges } from "../lib/swipe";
import { GENRE_LABELS, TYPE_LABELS } from "../lib/titles";
import type { QuizCard } from "../types/home";
import { Button } from "./ui/Button";
import { buttonClasses } from "./ui/button-classes";
import { BookmarkIcon, EyeIcon } from "./ui/icons";
import { Poster } from "./ui/Poster";
import { WatchedModal } from "./WatchedModal";

const toggleClass = (on: boolean): string =>
  `inline-flex items-center justify-center gap-2 rounded-[10px] border px-3 py-2 font-medium whitespace-nowrap transition disabled:cursor-not-allowed disabled:opacity-50 ${
    on
      ? "border-gold bg-gold-soft text-gold"
      : "border-border bg-white/5 text-text enabled:hover:bg-white/10"
  }`;

// Aparte, para que las queries solo existan con sesión.
const QuizMarks = ({ card }: { card: QuizCard }) => {
  const marks = useSwipeMarks(card.id, { withLists: false });
  const [asking, setAsking] = useState(false);
  const watched = !!marks.mia?.watched;
  const watchlist = !!marks.mia?.watchlist;
  const score = marks.mia?.score;

  return (
    <>
      <button
        type="button"
        aria-pressed={watchlist}
        disabled={!marks.ready}
        onClick={() => void marks.mark({ watchlist: !watchlist })}
        className={toggleClass(watchlist)}
      >
        <BookmarkIcon filled={watchlist} />
        Quiero verla
      </button>
      <button
        type="button"
        aria-pressed={watched}
        disabled={!marks.ready}
        // Igual que en /deslizar: apagarlo saca también el puntaje; prenderlo pasa por las estrellas.
        onClick={() =>
          watched ? void marks.mark({ watched: false, score: null }) : setAsking(true)
        }
        className={toggleClass(watched)}
      >
        <EyeIcon filled={watched} />
        Ya la vi
        {score ? ` ${score.toLocaleString("es-AR")}★` : ""}
      </button>
      {marks.failed && (
        <p
          role="alert"
          className="col-span-2 flex flex-wrap items-center gap-2 text-sm text-red-300"
        >
          No se pudieron cargar tus marcas.
          <Button variant="secondary" size="sm" onClick={marks.retry}>
            Reintentar
          </Button>
        </p>
      )}
      {asking && (
        <WatchedModal
          titleName={card.title}
          initialScore={score}
          onClose={() => setAsking(false)}
          onConfirm={(value) => {
            setAsking(false);
            void marks.mark(watchedChanges(value, score));
          }}
        />
      )}
    </>
  );
};

// Películas: cuánto dura. Series: cuántas temporadas.
const lengthLabel = (card: QuizCard): string | null => {
  if (card.type === "movie")
    return card.runtimeMinutes ? formatDuration(card.runtimeMinutes) : null;
  if (!card.seasonsCount) return null;
  return card.seasonsCount === 1 ? "1 temporada" : `${card.seasonsCount} temporadas`;
};

export const QuizMainCard = ({ card, from }: { card: QuizCard; from: string }) => {
  const { data: session } = useSession();
  const [failed, setFailed] = useState(false);
  const backdrop = failed ? null : card.backdropUrl;
  const facts = [
    card.year,
    TYPE_LABELS[card.type],
    card.genre && GENRE_LABELS[card.genre],
    lengthLabel(card),
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <article
      aria-labelledby="quiz-main-title"
      className="grid overflow-hidden rounded-2xl border border-gold/40 bg-surface md:grid-cols-[3fr_2fr]"
    >
      {backdrop ? (
        <div className="relative aspect-video md:aspect-auto md:min-h-80">
          {/* Decorativa: el título está en texto. */}
          <img
            src={backdrop}
            alt=""
            onError={() => setFailed(true)}
            className="absolute inset-0 size-full object-cover"
          />
        </div>
      ) : (
        <div className="flex items-center justify-center bg-surface-2/50 p-4">
          <Poster
            title={card.title}
            src={card.posterUrl ?? undefined}
            placeholder={TYPE_LABELS[card.type]}
            className="w-44 md:w-56"
          />
        </div>
      )}
      <div className="flex min-w-0 flex-col items-start justify-center gap-3 p-4 md:p-6">
        <h2 id="quiz-main-title" className="text-2xl font-bold text-balance">
          {card.title}
        </h2>
        <p className="text-sm text-muted">{facts}</p>
        {card.tmdbRating !== null && (
          <p className="text-sm">
            <span className="text-muted">Puntaje </span>
            <span aria-hidden="true" className="text-gold">
              ★{" "}
            </span>
            <span className="font-semibold">{card.tmdbRating.toFixed(1)}</span>
            <span className="sr-only"> de 10</span>
          </p>
        )}
        {card.overview && <p className="line-clamp-4 text-sm text-text/80">{card.overview}</p>}
        {/* "Ver detalle" a lo ancho y las marcas de a dos; con la tarjeta apilada en tablet, en fila. */}
        <div className="grid w-full grid-cols-2 gap-2 pt-1 sm:flex sm:flex-wrap md:grid">
          <Link
            to={`/titulos/${card.id}`}
            state={{ from }}
            className={buttonClasses("primary", "md", "col-span-2")}
          >
            Ver detalle
          </Link>
          {session && <QuizMarks card={card} />}
        </div>
      </div>
    </article>
  );
};
