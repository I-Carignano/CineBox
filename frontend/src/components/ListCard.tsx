// Card de una lista (presentacional): portada con hasta 4 pósters en mosaico 2x2, nombre, dueño (Avatar +
// @username) y cantidad de títulos. Candado si es privada; aviso si un moderador la ocultó. Toda la card es un
// <Link> al detalle.
// Con onEdit (quien la muestra decide que es del usuario logueado): borde dorado y un lápiz redondo sobre la portada
// que abre la edición. El lápiz es un hermano del <Link>, no un hijo (un botón adentro de un link es HTML inválido),
// posicionado encima: tocarlo no navega; el resto de la card, sí.
import { Link } from "react-router";
import { itemsLabel, listPath } from "../lib/lists";
import { authorName, isDeletedAuthor } from "../lib/ratings";
import type { ListOwner, ListSummary } from "../types/list";
import { Avatar } from "./ui/Avatar";
import { FilmIcon, LockIcon, PencilIcon } from "./ui/icons";
import { Skeleton } from "./ui/Skeleton";

// 1 columna en celular (375 px), 2 / 3 / 4 a medida que hay lugar.
export const LIST_GRID_CLASS =
  "grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4";

// Mosaico de la portada: los pósters que haya y el resto, celdas vacías (la card mide siempre lo mismo).
// className: ancho y redondeo (el panel "Mis listas" la usa en miniatura).
export const ListCover = ({
  posters,
  className = "rounded-[10px]",
}: {
  posters: string[];
  className?: string;
}) => (
  <div
    className={`grid aspect-[4/3] grid-cols-2 grid-rows-2 gap-0.5 overflow-hidden bg-surface-2 ${className}`}
  >
    {Array.from({ length: 4 }, (_, index) =>
      posters[index] ? (
        <img
          key={index}
          src={posters[index]}
          alt=""
          loading="lazy"
          className="size-full object-cover object-top"
        />
      ) : (
        <span key={index} className="flex items-center justify-center bg-surface-2 text-muted">
          {index === 0 && posters.length === 0 && <FilmIcon className="size-6" />}
        </span>
      ),
    )}
  </div>
);

// Avatar + "@usuario" (o el nombre si no tiene username; "Usuario eliminado" si se borró la cuenta).
export const ListOwnerTag = ({ owner, size = "sm" }: { owner: ListOwner; size?: "sm" | "md" }) => (
  <span className="flex min-w-0 items-center gap-2">
    <Avatar name={owner.name ?? owner.username} image={owner.image} size={size} />
    <span
      className={`truncate text-sm ${isDeletedAuthor(owner) ? "text-muted italic" : "text-muted"}`}
    >
      {owner.username ? `@${owner.username}` : authorName(owner)}
    </span>
  </span>
);

interface ListCardProps {
  list: ListSummary;
  // Solo para una lista propia: muestra el borde dorado y el lápiz.
  onEdit?: () => void;
}

export const ListCard = ({ list, onEdit }: ListCardProps) => (
  <div className="relative">
    <ListCardLink list={list} own={!!onEdit} />
    {onEdit && (
      <button
        type="button"
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          onEdit();
        }}
        aria-label="Editar mi lista"
        title="Tu lista"
        // top/right 5 = el padding de la card (3) + un margen sobre la portada.
        className="absolute top-5 right-5 flex size-8 items-center justify-center rounded-full bg-black/60 text-gold shadow-md backdrop-blur-sm transition hover:bg-black/80"
      >
        <PencilIcon className="size-4" />
      </button>
    )}
  </div>
);

// Propia: borde dorado de 2 px sin correr el layout (border de 1 px + ring de 1 px), igual que las demás de alto.
const ListCardLink = ({ list, own }: { list: ListSummary; own: boolean }) => (
  <Link
    to={listPath(list._id)}
    className={`group flex h-full flex-col gap-3 rounded-xl border bg-surface p-3 shadow-sm transition hover:border-gold ${
      own ? "border-gold ring-1 ring-gold" : "border-border"
    }`}
  >
    <ListCover posters={list.posters} />
    <div className="flex flex-col gap-1">
      <span className="flex items-center gap-1.5">
        <span className="line-clamp-1 font-semibold group-hover:text-gold">{list.name}</span>
        {!list.isPublic && (
          <>
            <LockIcon className="size-4 shrink-0 text-muted" />
            <span className="sr-only">(privada)</span>
          </>
        )}
      </span>
      <span className="flex items-center justify-between gap-2">
        <ListOwnerTag owner={list.owner} />
        <span className="shrink-0 text-xs text-muted">{itemsLabel(list.itemsCount)}</span>
      </span>
      {!list.active && (
        <span className="self-start rounded bg-amber-500/15 px-2 py-0.5 text-xs font-semibold text-amber-300">
          Oculta por un moderador
        </span>
      )}
    </div>
  </Link>
);

export const ListCardSkeleton = () => (
  <div className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-3">
    <Skeleton className="aspect-[4/3] w-full rounded-[10px]" />
    <Skeleton className="h-5 w-3/4" />
    <Skeleton className="h-4 w-1/2" />
  </div>
);
