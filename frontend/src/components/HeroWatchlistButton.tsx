// "+ Quiero verla" del carrusel grande: agrega el título a "Para ver" con el mismo PUT de calificaciones que usa el
// detalle. Si ya está dice "En tu lista" (sacarlo se hace desde el detalle: acá un toque de más no borra nada). Sin
// sesión lleva a /login y después vuelve.
import { useState } from "react";
import { Link, useLocation } from "react-router";
import { useToast } from "../hooks/useToast";
import { getErrorMessage } from "../lib/api";
import { useSession } from "../lib/auth-client";
import { useGetRatingSummaryQuery, useUpsertRatingMutation } from "../store/api";
import { buttonClasses } from "./ui/button-classes";
import { BookmarkIcon } from "./ui/icons";

interface HeroWatchlistButtonProps {
  titleId: string;
  titleName: string;
  // El título que se está viendo: solo de ese se pregunta si ya está en la lista.
  active: boolean;
}

const className = buttonClasses("secondary", "md", "backdrop-blur-sm sm:px-6 sm:py-2.5");

const SignedInButton = ({ titleId, titleName, active }: HeroWatchlistButtonProps) => {
  const { showToast } = useToast();
  // Una vez visto queda suscripto, así al volver a ese título no parpadea.
  const [seen, setSeen] = useState(active);
  if (active && !seen) setSeen(true);

  // refetchOnMountOrArgChange: `mia` depende de quién mira (mismo criterio que useRatingSummary).
  const { data } = useGetRatingSummaryQuery(
    { titleId, season: null },
    { skip: !seen, refetchOnMountOrArgChange: true },
  );
  const [upsertRating, { data: saved, isLoading }] = useUpsertRatingMutation();
  // saved: se ve al instante, sin esperar a que vuelva el resumen.
  const onList = saved?.watchlist === true || data?.mia?.watchlist === true;

  const add = async () => {
    if (onList || isLoading) return;
    try {
      await upsertRating({ titleId, data: { season: null, watchlist: true } }).unwrap();
      showToast('La agregaste a "Para ver".');
    } catch (err) {
      showToast(`No se pudo guardar: ${getErrorMessage(err)}`, "error");
    }
  };

  return (
    // aria-disabled y no disabled: el foco del teclado se queda en el botón después de agregar.
    <button
      type="button"
      onClick={add}
      aria-disabled={onList || isLoading}
      aria-busy={isLoading || undefined}
      aria-label={
        onList
          ? `En tu lista: ${titleName} ya está en Para ver`
          : `Quiero verla: agregar ${titleName} a Para ver`
      }
      className={`${className} ${onList ? "cursor-default text-gold" : ""} ${isLoading ? "cursor-wait opacity-70" : ""}`}
    >
      {onList ? (
        <>
          <BookmarkIcon filled className="size-4" />
          En tu lista
        </>
      ) : (
        "+ Quiero verla"
      )}
    </button>
  );
};

export const HeroWatchlistButton = (props: HeroWatchlistButtonProps) => {
  const { data: session, isPending } = useSession();
  const location = useLocation();

  // Hasta saber si hay sesión no se muestra: si no, un toque rápido mandaría al login a alguien que ya entró.
  if (isPending) return null;
  if (session) return <SignedInButton {...props} />;
  return (
    <Link
      to="/login"
      state={{ from: location, back: true }}
      aria-label={`Quiero verla: iniciá sesión para agregar ${props.titleName} a Para ver`}
      className={className}
    >
      + Quiero verla
    </Link>
  );
};
