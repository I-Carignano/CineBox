// Una reseña pública: avatar, nombre, @usuario, estrellas, fecha, temporada (si es de una) y "Le gustó".
// Si tiene spoilers, el texto aparece borroso hasta que se toca "Mostrar spoiler". Si el autor se eliminó,
// dice "Usuario eliminado". En las propias aparecen "Editar" y "Borrar" (las acciones las decide el padre).
import { useState, type ReactNode } from "react";
import { Link } from "react-router";
import { formatDate } from "../lib/format";
import { authorName, isDeletedAuthor, seasonLabel } from "../lib/ratings";
import type { RatingView } from "../types/rating";
import { Avatar } from "./ui/Avatar";
import { Stars } from "./ui/Stars";

interface ReviewCardProps {
  review: RatingView;
  // Muestra un link al título arriba (en "Mi actividad"; en el detalle ya se sabe de qué título es)
  showTitle?: boolean;
  // Botones de la reseña propia (Editar / Borrar)
  actions?: ReactNode;
}

export const ReviewCard = ({ review, showTitle = false, actions }: ReviewCardProps) => {
  const [revealed, setRevealed] = useState(false);
  const deleted = isDeletedAuthor(review.author);
  const hidden = review.hasSpoilers && !revealed;

  return (
    <article className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-4">
      <header className="flex flex-wrap items-start gap-3">
        <Avatar
          name={review.author.name ?? review.author.username}
          image={review.author.image}
          size="sm"
        />
        <div className="flex min-w-0 flex-1 flex-col">
          <p className="flex flex-wrap items-baseline gap-x-2">
            <span className={deleted ? "text-muted italic" : "font-semibold"}>
              {authorName(review.author)}
            </span>
            {review.author.name && review.author.username && (
              <span className="text-sm text-muted">@{review.author.username}</span>
            )}
          </p>
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
            {review.score !== undefined && <Stars value={review.score} size="sm" />}
            <time dateTime={review.createdAt}>{formatDate(review.createdAt)}</time>
            {review.season !== null && (
              <span className="rounded bg-surface-2 px-1.5 py-0.5 font-medium text-text">
                {seasonLabel(review.season)}
              </span>
            )}
            {review.liked && (
              <span className="text-gold">
                <span aria-hidden="true">♥</span> Le gustó
              </span>
            )}
          </p>
        </div>
        {actions && <div className="flex gap-2">{actions}</div>}
      </header>

      {showTitle && review.title && (
        <Link
          to={`/titulos/${review.title._id}`}
          className="text-sm font-medium text-gold hover:underline"
        >
          {review.title.title}
        </Link>
      )}

      {/* Con spoilers tapados, alto mínimo para que entren el aviso y el botón aunque la reseña sea corta. */}
      <div className={`relative ${hidden ? "min-h-24" : ""}`}>
        <p
          aria-hidden={hidden || undefined}
          className={`break-words whitespace-pre-line text-text ${hidden ? "pointer-events-none blur-sm select-none" : ""}`}
        >
          {review.review}
        </p>
        {hidden && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-center">
            <span className="rounded bg-amber-500/15 px-2 py-0.5 text-xs font-semibold text-amber-300">
              Contiene spoilers
            </span>
            <button
              type="button"
              onClick={() => setRevealed(true)}
              className="rounded-[10px] border border-border bg-bg/80 px-3 py-1.5 text-sm font-medium hover:border-gold hover:text-gold"
            >
              Mostrar spoiler
            </button>
          </div>
        )}
      </div>
    </article>
  );
};
