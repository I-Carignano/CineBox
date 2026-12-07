// Insignia del nivel del usuario (DF69): píldora oscura con una estrella dorada y el nombre ("Cinéfilo"). El nivel sale
// de GET /perfil/resumen (DF41, por títulos vistos): el mismo dato y la misma caché que usa /perfil, sin endpoint nuevo.
// Mientras carga o si falla no se muestra nada (es un adorno del header, no tiene que estorbar). Lleva al perfil.
import { Link } from "react-router";
import { useGetProfileSummaryQuery } from "../store/api";
import { StarIcon } from "./ui/icons";

interface LevelBadgeProps {
  asLink?: boolean; // en el header lleva al perfil; dentro del menú del perfil es solo la insignia
  className?: string;
}

export const LevelBadge = ({ asLink = false, className = "" }: LevelBadgeProps) => {
  const { data } = useGetProfileSummaryQuery();
  if (!data) return null;

  const classes = `inline-flex items-center gap-1.5 rounded-full border border-border bg-bg px-2.5 py-1 text-xs font-medium whitespace-nowrap ${className}`;
  const content = (
    <>
      <StarIcon className="size-3.5 text-gold" />
      <span>{data.level.name}</span>
    </>
  );

  return asLink ? (
    <Link
      to="/perfil"
      aria-label={`Tu nivel: ${data.level.name}. Ir a tu perfil`}
      className={`${classes} transition hover:border-gold/60`}
    >
      {content}
    </Link>
  ) : (
    <span className={classes}>
      <span className="sr-only">Tu nivel: </span>
      {content}
    </span>
  );
};
