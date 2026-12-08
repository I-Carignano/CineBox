// Nivel y contadores del encabezado de /perfil (F7, DF41), con los datos de GET /perfil/resumen:
//   - Nivel: nombre, próximo nivel y barra de progreso. El nivel sale de los títulos vistos (la regla vive en el
//     backend; acá solo se muestra).
//   - Contadores: vistas, para ver, me gusta, reseñas y listas (títulos distintos, no calificaciones sueltas).
// La consulta la hace la página (los contadores también los usan las pestañas): acá solo se dibuja. Mientras carga
// muestra un skeleton y, si falla, un error con "Reintentar". Sin actividad es un usuario Espectador con todo en 0
// (no hay un estado "vacío" aparte: la barra y los contadores en cero ya lo dicen).
import { getErrorMessage } from "../lib/api";
import { plural } from "../lib/ratings";
import type { ProfileCounts, ProfileLevel, ProfileSummary } from "../types/profile";
import { ErrorState } from "./ui/ErrorState";
import { LevelIcon } from "./LevelIcon";
import { Skeleton } from "./ui/Skeleton";

const STATS: { key: keyof ProfileCounts; label: string }[] = [
  { key: "watched", label: "Vistas" },
  { key: "watchlist", label: "Para ver" },
  { key: "liked", label: "Me gusta" },
  { key: "reviews", label: "Reseñas" },
  { key: "lists", label: "Listas" },
];

const LevelProgress = ({ level }: { level: ProfileLevel }) => {
  const missing = level.next ? level.next.at - level.points : 0;
  return (
    <div className="flex w-full max-w-sm flex-col items-center gap-2">
      {/* DF79: ícono grande del nivel (44 px) a la izquierda; el nombre y, abajo, el próximo nivel con su ícono chico.
          Con nombres largos (DF77) el texto pasa a dos líneas dentro de su columna sin romper el layout. */}
      <div className="flex max-w-full items-center justify-center gap-3">
        <LevelIcon level={level.key} size={44} />
        <div className="min-w-0 text-left">
          <p className="font-display font-semibold text-gold">{level.name}</p>
          {level.next && (
            <p className="flex flex-wrap items-center gap-x-1.5 text-sm text-muted">
              <span aria-hidden="true">→</span>
              <span className="sr-only">Próximo nivel: </span>
              <LevelIcon level={level.next.key} size={18} />
              <span>{level.next.name}</span>
            </p>
          )}
        </div>
      </div>
      <div
        role="progressbar"
        aria-label={level.next ? `Progreso hacia ${level.next.name}` : "Nivel máximo alcanzado"}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={level.percent}
        className="h-2 w-full overflow-hidden rounded-full bg-surface-2"
      >
        <div className="h-full rounded-full bg-gold" style={{ width: `${level.percent}%` }} />
      </div>
      <p className="text-center text-xs text-muted">
        {plural(level.points, "título visto", "títulos vistos")}
        {level.next
          ? ` · ${missing === 1 ? "te falta" : "te faltan"} ${missing} para ${level.next.name}`
          : " · nivel máximo"}
      </p>
    </div>
  );
};

interface ProfileSummaryBlockProps {
  data?: ProfileSummary;
  isLoading: boolean;
  isFetching: boolean;
  error?: unknown;
  onRetry: () => void;
}

export const ProfileSummaryBlock = ({
  data,
  isLoading,
  isFetching,
  error,
  onRetry,
}: ProfileSummaryBlockProps) => {
  if (isLoading) {
    return (
      <div role="status" className="flex w-full flex-col items-center gap-4">
        <span className="sr-only">Cargando tu perfil...</span>
        <div className="flex w-full max-w-xs flex-col items-center gap-2">
          <Skeleton className="h-6 w-40" />
          <Skeleton className="h-2 w-full" />
          <Skeleton className="h-4 w-48" />
        </div>
        <div className="grid w-full max-w-md grid-cols-5 gap-2">
          {STATS.map(({ key }) => (
            <Skeleton key={key} className="h-16 rounded-xl" />
          ))}
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <ErrorState
        title="No se pudo cargar tu resumen"
        message={getErrorMessage(error)}
        onRetry={onRetry}
        retrying={isFetching}
      />
    );
  }

  return (
    <div className="flex w-full flex-col items-center gap-4">
      <LevelProgress level={data.level} />
      <dl className="grid w-full max-w-md grid-cols-5 gap-2">
        {STATS.map(({ key, label }) => (
          <div
            key={key}
            className="flex min-w-0 flex-col-reverse items-center gap-0.5 rounded-xl border border-border bg-surface px-0.5 py-3"
          >
            <dt className="max-w-full text-center text-[11px] leading-tight text-muted sm:text-xs">
              {label}
            </dt>
            <dd className="text-xl font-semibold">{data.counts[key].toLocaleString("es-AR")}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
};
