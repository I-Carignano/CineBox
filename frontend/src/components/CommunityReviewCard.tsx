// Una reseña de la Comunidad (DF73): póster chico, título (link al detalle) con año y tipo, estrellas, el texto y,
// arriba, el autor (link a su perfil público) con foto, nombre, insignia de nivel y fecha relativa.
// - Si viene recortada (`truncated`), "Ver más" lleva al título, donde está completa.
// - Con spoilers, el texto queda borroso y oculto para lectores de pantalla hasta tocar "Mostrar spoiler".
// - Sin `author` (en el perfil público, donde ya se sabe de quién es) no se dibuja esa fila.
// `compact` (carrusel del inicio): el texto se corta a 4 renglones.
import { useState } from "react";
import { Link } from "react-router";
import { userPath } from "../lib/community";
import { formatDate, formatRelative } from "../lib/format";
import { authorName, seasonLabel } from "../lib/ratings";
import { TYPE_LABELS } from "../lib/titles";
import type { CommunityReview } from "../types/community";
import { LevelPill } from "./LevelPill";
import { Avatar } from "./ui/Avatar";
import { Poster } from "./ui/Poster";
import { Skeleton } from "./ui/Skeleton";
import { Stars } from "./ui/Stars";

type ReviewData = Omit<CommunityReview, "author"> & Partial<Pick<CommunityReview, "author">>;

interface CommunityReviewCardProps {
  review: ReviewData;
  // Ruta a la que vuelve el "Volver" del detalle
  from: string;
  compact?: boolean;
}

export const CommunityReviewCard = ({
  review,
  from,
  compact = false,
}: CommunityReviewCardProps) => {
  const [revealed, setRevealed] = useState(false);
  const hidden = review.hasSpoilers && !revealed;
  const { author, title } = review;
  const titlePath = `/titulos/${title.id}`;

  return (
    <article className="flex h-full min-w-0 flex-col gap-3 rounded-xl border border-border bg-surface p-4">
      {author && (
        <header className="flex min-w-0 items-center gap-2">
          <Link
            to={userPath(author.id)}
            className="group flex min-w-0 flex-1 items-center gap-2 rounded-lg"
          >
            <Avatar name={author.name ?? author.username} image={author.image} size="sm" />
            <span className="flex min-w-0 flex-col">
              <span className="truncate text-sm font-semibold group-hover:text-gold">
                {authorName(author)}
              </span>
              {author.name && author.username && (
                <span className="truncate text-xs text-muted">@{author.username}</span>
              )}
            </span>
          </Link>
          <LevelPill
            levelKey={author.level.key}
            name={author.level.name}
            className="hidden max-w-[50%] min-w-0 min-[420px]:inline-flex"
          />
        </header>
      )}

      <div className="flex min-w-0 gap-3">
        <Link to={titlePath} state={{ from }} className="w-16 shrink-0 sm:w-20" tabIndex={-1}>
          <Poster
            title={title.title}
            src={title.posterUrl ?? undefined}
            placeholder={TYPE_LABELS[title.type]}
          />
        </Link>
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <Link to={titlePath} state={{ from }} className="min-w-0 rounded">
            <span className="line-clamp-2 font-semibold hover:text-gold">{title.title}</span>
          </Link>
          <p className="text-xs text-muted">
            {[title.year, TYPE_LABELS[title.type]].filter(Boolean).join(" · ")}
            {review.season !== null && ` · ${seasonLabel(review.season)}`}
          </p>
          {review.score !== null && <Stars value={review.score} size="sm" />}

          {/* Con spoilers tapados, alto mínimo para que entren el aviso y el botón aunque la reseña sea corta. */}
          <div className={`relative ${hidden ? "min-h-24" : ""}`}>
            <p
              aria-hidden={hidden || undefined}
              className={`text-sm break-words whitespace-pre-line text-text/90 ${
                compact ? "line-clamp-4" : ""
              } ${hidden ? "pointer-events-none blur-sm select-none" : ""}`}
            >
              {review.text}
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
          {review.truncated && !hidden && (
            <Link
              to={titlePath}
              state={{ from }}
              className="self-start rounded text-sm font-medium text-gold hover:underline"
            >
              Ver más<span className="sr-only"> de la reseña de {title.title}</span>
            </Link>
          )}
        </div>
      </div>

      <p className="mt-auto text-xs text-muted">
        <time dateTime={review.createdAt} title={formatDate(review.createdAt)}>
          {formatRelative(review.createdAt)}
        </time>
      </p>
    </article>
  );
};

export const CommunityReviewSkeleton = () => (
  <div className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-4">
    <div className="flex items-center gap-2">
      <Skeleton className="size-8 rounded-full" />
      <Skeleton className="h-4 w-32" />
    </div>
    <div className="flex gap-3">
      <Skeleton className="aspect-[2/3] w-16 shrink-0 rounded-[10px] sm:w-20" />
      <div className="flex flex-1 flex-col gap-2">
        <Skeleton className="h-5 w-3/4" />
        <Skeleton className="h-4 w-1/2" />
        <Skeleton className="h-16 w-full" />
      </div>
    </div>
  </div>
);
