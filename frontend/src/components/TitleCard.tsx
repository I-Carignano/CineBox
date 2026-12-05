// Cards de póster (presentacionales): no saben nada de axios ni de estado.
// - TitleCard: un título del catálogo. Toda la card es un <Link> al detalle; `from` viaja en el state para que
//   "Volver" del detalle regrese a la misma lista (con sus filtros).
// - HomeTitleCard: la misma card, para las tarjetas resumidas del inicio (HomeCard).
// - TmdbResultCard: un resultado de TMDB. Si ya está en el catálogo (localId) es un link al detalle local;
//   si no, es un botón que avisa con onOpen (la página lo trae de TMDB y navega).
import { Link } from "react-router";
import { formatYear } from "../lib/format";
import { GENRE_LABELS, TYPE_LABELS, type TitleType } from "../lib/titles";
import type { HomeCard } from "../types/home";
import type { Title, TmdbSearchResult } from "../types/title";
import { Poster } from "./ui/Poster";
import { Skeleton } from "./ui/Skeleton";

interface CardBodyProps {
  name: string;
  type: TitleType;
  posterUrl?: string | null;
  score?: number | null;
  details: string;
  busy?: boolean;
}

const CardBody = ({ name, type, posterUrl, score, details, busy = false }: CardBodyProps) => (
  <>
    <div className="relative w-full">
      <Poster
        title={name}
        src={posterUrl ?? undefined}
        placeholder={TYPE_LABELS[type]}
        score={score ?? undefined}
        badge={type === "series" ? "SERIE" : undefined}
        className="w-full ring-gold transition group-hover:ring-2"
      />
      {busy && (
        <span className="absolute inset-0 flex items-center justify-center rounded-[10px] bg-black/60">
          <span
            aria-hidden="true"
            className="size-6 animate-spin rounded-full border-2 border-gold border-r-transparent"
          />
        </span>
      )}
    </div>
    <span className="flex flex-1 flex-col gap-0.5 text-left">
      <span className="line-clamp-2 text-sm font-semibold group-hover:text-gold">{name}</span>
      {details && <span className="text-xs text-muted">{details}</span>}
    </span>
  </>
);

const cardClass = "group flex w-full flex-col gap-2 rounded-[10px]";

// "1999 · Drama": año y primer género, lo que haya.
const titleDetails = (title: Title): string =>
  [title.releaseDate && formatYear(title.releaseDate), title.genres[0] && GENRE_LABELS[title.genres[0]]]
    .filter(Boolean)
    .join(" · ");

interface TitleCardProps {
  title: Title;
  // Ruta (con query) a la que vuelve el "Volver" del detalle
  from: string;
}

export const TitleCard = ({ title, from }: TitleCardProps) => (
  <Link to={`/titulos/${title._id}`} state={{ from }} className={cardClass}>
    <CardBody
      name={title.title}
      type={title.type}
      posterUrl={title.posterUrl}
      score={title.tmdbRating}
      details={titleDetails(title)}
    />
  </Link>
);

export const HomeTitleCard = ({ card, from }: { card: HomeCard; from: string }) => (
  <Link to={`/titulos/${card.id}`} state={{ from }} className={cardClass}>
    <CardBody
      name={card.title}
      type={card.type}
      posterUrl={card.posterUrl}
      score={card.tmdbRating}
      details={[card.year, card.genre && GENRE_LABELS[card.genre]].filter(Boolean).join(" · ")}
    />
  </Link>
);

interface TmdbResultCardProps {
  result: TmdbSearchResult;
  from: string;
  busy: boolean;
  onOpen: (result: TmdbSearchResult) => void;
}

export const TmdbResultCard = ({ result, from, busy, onOpen }: TmdbResultCardProps) => {
  const details = [result.releaseDate?.slice(0, 4), TYPE_LABELS[result.type]].filter(Boolean).join(" · ");
  const body = (
    <CardBody
      name={result.title}
      type={result.type}
      posterUrl={result.posterUrl}
      score={result.tmdbRating}
      details={details}
      busy={busy}
    />
  );

  if (result.localId) {
    return (
      <Link to={`/titulos/${result.localId}`} state={{ from }} className={cardClass}>
        {body}
      </Link>
    );
  }

  return (
    <button
      type="button"
      onClick={() => onOpen(result)}
      disabled={busy}
      aria-busy={busy || undefined}
      aria-label={busy ? `Abriendo ${result.title}...` : undefined}
      className={`${cardClass} cursor-pointer disabled:cursor-wait`}
    >
      {body}
    </button>
  );
};

// Misma forma que la card, para la grilla mientras carga.
export const TitleCardSkeleton = () => (
  <div className="flex w-full flex-col gap-2">
    <Skeleton className="aspect-[2/3] w-full rounded-[10px]" />
    <Skeleton className="h-4 w-4/5" />
    <Skeleton className="h-3 w-1/2" />
  </div>
);

// Grilla de pósters: 2 / 3 / 4 / 6 columnas.
export const TITLE_GRID_CLASS = "grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6";
