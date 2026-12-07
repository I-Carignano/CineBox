// Cards de póster (presentacionales): no saben nada de axios ni de estado.
// - TitleCard: un título del catálogo. Toda la card es un <Link> al detalle; `from` viaja en el state para que
//   "Volver" del detalle regrese a la misma lista (con sus filtros).
// - HomeTitleCard: la misma card, para las tarjetas resumidas del inicio (HomeCard).
// - PickerTitleCard: un título dentro del selector de títulos (DF62). No navega: se marca y se desmarca.
// - SearchResultCard: un resultado de /buscar. Si está en el catálogo (localId) es un link a su detalle; si no, es
//   un botón que avisa con onOpen (la página lo trae al catálogo y navega).
import { Link } from "react-router";
import { formatYear } from "../lib/format";
import type { SearchItem } from "../lib/search";
import { GENRE_LABELS, TYPE_LABELS, type TitleType } from "../lib/titles";
import type { HomeCard } from "../types/home";
import type { Title } from "../types/title";
import { CheckIcon } from "./ui/icons";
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
  [
    title.releaseDate && formatYear(title.releaseDate),
    title.genres[0] && GENRE_LABELS[title.genres[0]],
  ]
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

interface PickerTitleCardProps {
  title: Title;
  selected: boolean;
  // Bloqueado (ej.: "Ya en la lista"): no se puede marcar.
  disabledLabel?: string;
  // Aviso que NO bloquea (ej.: "Ya reseñado").
  noteLabel?: string;
  onToggle: () => void;
}

// Mientras se elige, la tarjeta no muestra el puntaje ni la etiqueta Película/Serie (distraen del póster): arriba a la
// derecha hay un círculo vacío que se llena con un tilde al marcarla. Marcada: borde dorado con un leve brillo.
// Todo el botón marca y desmarca (aria-pressed), también con el teclado (Enter o Espacio).
export const PickerTitleCard = ({
  title,
  selected,
  disabledLabel,
  noteLabel,
  onToggle,
}: PickerTitleCardProps) => {
  const disabled = !!disabledLabel;
  const label = disabledLabel ?? noteLabel;
  return (
    <button
      type="button"
      onClick={onToggle}
      disabled={disabled}
      aria-pressed={selected}
      className={`${cardClass} text-left ${disabled ? "cursor-not-allowed" : "cursor-pointer"}`}
    >
      <div className="relative w-full">
        <Poster
          title={title.title}
          src={title.posterUrl}
          placeholder={TYPE_LABELS[title.type]}
          className={`w-full transition ${
            selected
              ? "shadow-[0_0_14px_rgba(232,173,51,0.5)] ring-2 ring-gold"
              : disabled
                ? "opacity-40"
                : "ring-gold group-hover:ring-2"
          }`}
        />
        <span
          aria-hidden="true"
          className={`absolute top-2 right-2 flex size-6 items-center justify-center rounded-full border-2 transition ${
            selected ? "border-gold bg-gold text-on-gold" : "border-white/80 bg-black/40"
          } ${disabled ? "opacity-0" : ""}`}
        >
          {selected && <CheckIcon className="size-3.5" />}
        </span>
        {label && (
          <span
            className={`absolute inset-x-0 bottom-0 rounded-b-[10px] bg-black/80 px-1 py-1 text-center text-[11px] font-semibold ${
              disabled ? "text-text" : "text-gold"
            }`}
          >
            {label}
          </span>
        )}
      </div>
      <span className="flex flex-1 flex-col gap-0.5">
        <span className={`line-clamp-2 text-sm font-semibold ${selected ? "text-gold" : ""}`}>
          {title.title}
        </span>
        <span className="text-xs text-muted">{titleDetails(title)}</span>
      </span>
    </button>
  );
};

interface SearchResultCardProps {
  item: SearchItem;
  from: string;
  busy: boolean;
  onOpen: (item: SearchItem) => void;
}

// Todas se ven igual (año · tipo), estén o no en el catálogo: solo cambia qué pasa al tocarlas.
export const SearchResultCard = ({ item, from, busy, onOpen }: SearchResultCardProps) => {
  const details = [item.releaseDate?.slice(0, 4), TYPE_LABELS[item.type]]
    .filter(Boolean)
    .join(" · ");
  const body = (
    <CardBody
      name={item.title}
      type={item.type}
      posterUrl={item.posterUrl}
      score={item.tmdbRating}
      details={details}
      busy={busy}
    />
  );

  if (item.localId) {
    return (
      <Link to={`/titulos/${item.localId}`} state={{ from }} className={cardClass}>
        {body}
      </Link>
    );
  }

  return (
    <button
      type="button"
      onClick={() => onOpen(item)}
      disabled={busy}
      aria-busy={busy || undefined}
      aria-label={busy ? `Abriendo ${item.title}...` : undefined}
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
export const TITLE_GRID_CLASS =
  "grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6";
