// Insignia de nivel de CUALQUIER usuario (DF73): la misma píldora que LevelBadge (DF69), pero con el nivel que viene en
// la respuesta de la Comunidad. LevelBadge es la del usuario logueado (sale de su resumen del perfil).
import { StarIcon } from "./ui/icons";

export const LEVEL_PILL_CLASS =
  "inline-flex items-center gap-1.5 rounded-full border border-border bg-bg px-2.5 py-1 text-xs font-medium whitespace-nowrap";

export const LevelPill = ({ name, className = "" }: { name: string; className?: string }) => (
  <span className={`${LEVEL_PILL_CLASS} ${className}`}>
    <StarIcon className="size-3.5 text-gold" />
    <span className="sr-only">Nivel: </span>
    {name}
  </span>
);
