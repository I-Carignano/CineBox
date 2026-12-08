// Insignia de nivel de CUALQUIER usuario (DF73): la misma píldora que LevelBadge (DF69), pero con el nivel que viene en
// la respuesta de la Comunidad. LevelBadge es la del usuario logueado (sale de su resumen del perfil).
import { LevelIcon } from "./LevelIcon";

// Mismo lado que la estrella anterior (size-3.5 = 14 px): el ancho de la píldora y los cortes de la barra no cambian.
export const LEVEL_ICON_SIZE = 14;

const PILL_BASE =
  "inline-flex items-center gap-1.5 border border-border bg-bg px-2.5 py-1 text-xs font-medium";
// Barra de escritorio (LevelBadge con asLink): píldora de una sola línea; el ancho máximo y el "…" los pone LevelBadge.
export const LEVEL_PILL_CLASS = `${PILL_BASE} rounded-full whitespace-nowrap`;
// Comunidad y perfil público: con los nombres largos ("Cinéfilo experimentado") el texto puede pasar a dos líneas en
// pantallas angostas en vez de romper el layout. rounded-2xl (16 px) se ve como píldora completa de una línea.
const LEVEL_PILL_WRAP_CLASS = `${PILL_BASE} max-w-full rounded-2xl leading-4`;

interface LevelPillProps {
  levelKey: string; // la key del nivel (DF79): elige el ícono; una clave desconocida muestra la estrella de Espectador
  name: string;
  className?: string;
}

export const LevelPill = ({ levelKey, name, className = "" }: LevelPillProps) => (
  <span className={`${LEVEL_PILL_WRAP_CLASS} ${className}`}>
    <LevelIcon level={levelKey} size={LEVEL_ICON_SIZE} />
    <span className="sr-only">Nivel: </span>
    <span className="min-w-0">{name}</span>
  </span>
);
