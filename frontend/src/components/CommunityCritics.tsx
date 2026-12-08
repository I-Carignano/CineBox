// Ranking de críticos (DF73): una lista numerada. Cada fila es un link al perfil público: posición, foto, nombre,
// @usuario, insignia de nivel y los contadores (reseñas, títulos vistos y listas). Las 3 primeras posiciones van en
// dorado. Lo usan la pestaña del ranking y el inicio.
import { Link } from "react-router";
import { userPath } from "../lib/community";
import { authorName, plural } from "../lib/ratings";
import type { CommunityCritic } from "../types/community";
import { LevelPill } from "./LevelPill";
import { Avatar } from "./ui/Avatar";
import { Skeleton } from "./ui/Skeleton";

export const CommunityCritics = ({
  critics,
  label,
}: {
  critics: CommunityCritic[];
  label: string;
}) => (
  <ol aria-label={label} className="flex flex-col gap-2">
    {critics.map((critic, index) => (
      <li key={critic.id}>
        <Link
          to={userPath(critic.id)}
          className="group flex min-w-0 items-center gap-3 rounded-xl border border-border bg-surface p-3 transition hover:border-gold sm:gap-4 sm:p-4"
        >
          <span
            aria-label={`Puesto ${index + 1}`}
            className={`w-7 shrink-0 text-center font-display text-xl font-bold ${
              index < 3 ? "text-gold" : "text-muted"
            }`}
          >
            {index + 1}
          </span>
          <Avatar name={critic.name ?? critic.username} image={critic.image} size="md" />
          <span className="flex min-w-0 flex-1 flex-col gap-1">
            <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="truncate font-semibold group-hover:text-gold">
                {authorName(critic)}
              </span>
              <LevelPill levelKey={critic.level.key} name={critic.level.name} />
            </span>
            {critic.name && critic.username && (
              <span className="truncate text-xs text-muted">@{critic.username}</span>
            )}
            <span className="flex flex-wrap gap-x-3 text-xs text-muted">
              <span>{plural(critic.counts.reviews, "reseña", "reseñas")}</span>
              <span>{plural(critic.counts.watched, "título visto", "títulos vistos")}</span>
              <span>{plural(critic.counts.lists, "lista", "listas")}</span>
            </span>
          </span>
        </Link>
      </li>
    ))}
  </ol>
);

export const CommunityCriticsSkeleton = ({ count = 5 }: { count?: number }) => (
  <div className="flex flex-col gap-2">
    {Array.from({ length: count }, (_, index) => (
      <div
        key={index}
        className="flex items-center gap-3 rounded-xl border border-border bg-surface p-3 sm:p-4"
      >
        <Skeleton className="h-6 w-7" />
        <Skeleton className="size-9 rounded-full" />
        <div className="flex flex-1 flex-col gap-2">
          <Skeleton className="h-4 w-1/2" />
          <Skeleton className="h-3 w-3/4" />
        </div>
      </div>
    ))}
  </div>
);
