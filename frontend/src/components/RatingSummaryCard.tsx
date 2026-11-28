// Resumen de la comunidad de un título (o de una temporada): promedio grande con estrellas, cuántos lo
// calificaron, "la vieron" y "les gusta", y barras de distribución de 5 a 0,5 estrellas.
// Presentacional: los datos los pide TitleRatings.
import { DISTRIBUTION_KEYS, formatScore, plural } from "../lib/ratings";
import type { RatingSummary } from "../types/rating";
import { Card } from "./ui/Card";
import { Stars } from "./ui/Stars";

interface RatingSummaryCardProps {
  summary: RatingSummary;
}

export const RatingSummaryCard = ({ summary }: RatingSummaryCardProps) => {
  const { average, ratingsCount, watchedCount, likedCount, distribution } = summary;
  // La barra más llena ocupa todo el ancho; el resto, en proporción.
  const max = Math.max(1, ...DISTRIBUTION_KEYS.map((key) => distribution[key] ?? 0));

  return (
    <Card className="grid gap-6 md:grid-cols-[minmax(0,14rem)_1fr]">
      <div className="flex flex-col items-center gap-2 text-center md:items-start md:text-left">
        <p className="text-sm text-muted">Promedio de CineBox</p>
        {average !== null ? (
          <>
            <p className="font-display text-5xl font-bold text-gold">
              {formatScore(average)}
              <span className="text-lg font-normal text-muted"> / 5</span>
            </p>
            <Stars value={average} size="lg" />
          </>
        ) : (
          <>
            <p className="font-display text-5xl font-bold text-muted">—</p>
            <Stars value={0} size="lg" />
          </>
        )}
        <p className="text-sm text-muted">
          {ratingsCount > 0
            ? plural(ratingsCount, "calificación", "calificaciones")
            : "Todavía sin puntajes"}
        </p>
        <dl className="mt-2 flex gap-6 text-sm">
          <div>
            <dt className="text-muted">La vieron</dt>
            <dd className="text-lg font-semibold">{watchedCount.toLocaleString("es-AR")}</dd>
          </div>
          <div>
            <dt className="text-muted">Les gusta</dt>
            <dd className="text-lg font-semibold">
              <span aria-hidden="true" className="text-gold">
                ♥{" "}
              </span>
              {likedCount.toLocaleString("es-AR")}
            </dd>
          </div>
        </dl>
      </div>

      <div>
        <p className="mb-2 text-sm text-muted">Distribución de puntajes</p>
        <ul className="flex flex-col gap-1.5">
          {DISTRIBUTION_KEYS.map((key) => {
            const count = distribution[key] ?? 0;
            const label = `${formatScore(Number(key))} ${key === "1" ? "estrella" : "estrellas"}`;
            return (
              <li
                key={key}
                className="grid grid-cols-[3.25rem_1fr_2.5rem] items-center gap-2 text-xs"
              >
                <span className="text-right text-muted">
                  {formatScore(Number(key))} <span aria-hidden="true">★</span>
                  <span className="sr-only">{label}</span>
                </span>
                <span className="h-2 overflow-hidden rounded-full bg-surface-2" aria-hidden="true">
                  <span
                    className="block h-full rounded-full bg-gold transition-all"
                    style={{ width: `${(count / max) * 100}%` }}
                  />
                </span>
                <span className="text-muted">
                  {count}
                  <span className="sr-only">
                    {" "}
                    {count === 1 ? "calificación" : "calificaciones"}
                  </span>
                </span>
              </li>
            );
          })}
        </ul>
      </div>
    </Card>
  );
};
