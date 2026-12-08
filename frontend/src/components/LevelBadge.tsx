// Insignia del nivel del usuario (DF69): píldora oscura con una estrella dorada y el nombre ("Cinéfilo"). El nivel sale
// de GET /perfil/resumen (DF41, por títulos vistos): el mismo dato y la misma caché que usa /perfil, sin endpoint nuevo.
// Mientras carga o si falla no se muestra nada (es un adorno del header, no tiene que estorbar). Lleva al perfil.
// En la barra de escritorio (asLink) el ancho tiene un tope (DF78): los nombres largos de DF77 ("Cinéfilo
// experimentado", "Leyenda del cineclub") se cortan con "…" en una sola línea para no empujar al resto de la barra;
// el nombre completo queda en el title y en el aria-label. Dentro del menú del perfil (celular) se muestra completo.
import { Link } from "react-router";
import { useGetProfileSummaryQuery } from "../store/api";
import { LEVEL_PILL_CLASS, LevelPill } from "./LevelPill";
import { StarIcon } from "./ui/icons";

// Ancho máximo de la insignia de la barra: el de "Aficionado" (104 px) más un poco; ver DF78.
const BADGE_MAX_WIDTH = "max-w-[120px]";

interface LevelBadgeProps {
  asLink?: boolean; // en el header lleva al perfil; dentro del menú del perfil es solo la insignia
  className?: string;
}

export const LevelBadge = ({ asLink = false, className = "" }: LevelBadgeProps) => {
  const { data } = useGetProfileSummaryQuery();
  if (!data) return null;

  const name = data.level.name;
  if (!asLink) return <LevelPill name={name} className={className} />;

  return (
    <Link
      to="/perfil"
      aria-label={`Tu nivel: ${name}. Ir a tu perfil`}
      title={`Nivel: ${name}`}
      className={`${LEVEL_PILL_CLASS} ${BADGE_MAX_WIDTH} ${className} transition hover:border-gold/60`}
    >
      <StarIcon className="size-3.5 shrink-0 text-gold" />
      <span className="min-w-0 truncate">{name}</span>
    </Link>
  );
};
