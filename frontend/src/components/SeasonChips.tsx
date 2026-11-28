// Fila de chips T1…Tn de una serie (scroll horizontal en celular). Cada chip lleva a /titulos/:id/temporada/:n;
// la temporada que se está viendo (active) va en dorado y con aria-current="page".
import { Link } from "react-router";
import { seasonLabel } from "../lib/ratings";
import type { Season } from "../types/title";

interface SeasonChipsProps {
  titleId: string;
  seasons: Season[];
  active?: number;
}

export const SeasonChips = ({ titleId, seasons, active }: SeasonChipsProps) => (
  <nav aria-label="Temporadas">
    <ul className="-mx-4 flex snap-x gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
      {seasons.map((season) => {
        const current = season.number === active;
        return (
          <li key={season.number} className="shrink-0 snap-start">
            <Link
              to={`/titulos/${titleId}/temporada/${season.number}`}
              aria-label={seasonLabel(season.number)}
              aria-current={current ? "page" : undefined}
              className={`inline-flex min-w-12 items-center justify-center rounded-full px-4 py-1.5 text-sm font-semibold transition ${
                current
                  ? "bg-gold text-on-gold"
                  : "border border-border bg-surface-2 text-text hover:border-gold hover:text-gold"
              }`}
            >
              T{season.number}
            </Link>
          </li>
        );
      })}
    </ul>
  </nav>
);
