// Fila de botones redondos del detalle (estilo Glynbox): Me gusta, Ya la vi, Para ver, Agregar a lista y
// Compartir. Los tres primeros son toggles que se guardan al tocarlos (PUT con solo ese campo: crea la
// calificación si no existía) y se ven dorados cuando están prendidos (aria-pressed). Marcar "Ya la vi" pone
// la fecha de hoy (el backend). "Agregar a lista" (F5) abre el modal con las listas propias. "Compartir" usa la
// hoja nativa del celular (navigator.share) y, si no existe, copia el link y avisa con un toast.
import { useState, type ReactNode } from "react";
import { useShare } from "../hooks/useShare";
import { useToast } from "../hooks/useToast";
import { getErrorMessage } from "../lib/api";
import { useUpsertRatingMutation } from "../store/api";
import type { Rating } from "../types/rating";
import { AddToListModal } from "./AddToListModal";
import { BookmarkIcon, EyeIcon, HeartIcon, ListPlusIcon, ShareIcon } from "./ui/icons";

type ToggleField = "liked" | "watched" | "watchlist";

interface RatingActionsProps {
  titleId: string;
  titleName: string;
  // null = la película o la serie completa
  season: number | null;
  mine: Rating | null;
}

const TOGGLES: {
  field: ToggleField;
  label: string;
  icon: (on: boolean) => ReactNode;
  on: string;
  off: string;
}[] = [
  {
    field: "liked",
    label: "Me gusta",
    icon: (on) => <HeartIcon filled={on} className="size-6" />,
    on: "Le pusiste Me gusta.",
    off: "Sacaste el Me gusta.",
  },
  {
    field: "watched",
    label: "Ya la vi",
    icon: (on) => <EyeIcon filled={on} className="size-6" />,
    on: "La marcaste como vista.",
    off: "Ya no figura como vista.",
  },
  {
    field: "watchlist",
    label: "Para ver",
    icon: (on) => <BookmarkIcon filled={on} className="size-6" />,
    on: 'La agregaste a "Para ver".',
    off: 'La sacaste de "Para ver".',
  },
];

const circleClass = (on: boolean) =>
  `flex size-12 items-center justify-center rounded-full border transition ${
    on
      ? "border-gold bg-gold-soft text-gold"
      : "border-border bg-surface-2 text-text group-hover:border-gold group-hover:text-gold"
  }`;

// Botón redondo con el texto abajo (siempre visible: en celular no hay hover para un tooltip).
const RoundButton = ({
  label,
  icon,
  on = false,
  pressed,
  busy = false,
  onClick,
}: {
  label: string;
  icon: ReactNode;
  on?: boolean;
  pressed?: boolean;
  busy?: boolean;
  onClick?: () => void;
}) => (
  <div className="group relative flex w-16 flex-col items-center gap-1.5">
    <button
      type="button"
      aria-label={label}
      aria-pressed={pressed}
      aria-busy={busy || undefined}
      title={label}
      disabled={busy}
      onClick={onClick}
      className="rounded-full disabled:cursor-wait"
    >
      <span className={circleClass(on)}>
        {busy ? (
          <span
            aria-hidden="true"
            className="size-5 animate-spin rounded-full border-2 border-current border-r-transparent"
          />
        ) : (
          icon
        )}
      </span>
    </button>
    <span
      aria-hidden="true"
      className={`text-center text-xs leading-tight ${on ? "text-gold" : "text-muted"}`}
    >
      {label}
    </span>
  </div>
);

export const RatingActions = ({ titleId, titleName, season, mine }: RatingActionsProps) => {
  const { showToast } = useToast();
  const share = useShare();
  const [upsertRating] = useUpsertRatingMutation();
  // El toggle que se está guardando (uno a la vez: el estado sale del servidor después de cada uno).
  const [busy, setBusy] = useState<ToggleField | null>(null);
  const [addingToList, setAddingToList] = useState(false);

  const toggle = async (field: ToggleField) => {
    const next = !(mine?.[field] ?? false);
    setBusy(field);
    try {
      await upsertRating({ titleId, data: { season, [field]: next } }).unwrap();
      const item = TOGGLES.find((toggleItem) => toggleItem.field === field)!;
      showToast(next ? item.on : item.off);
    } catch (err) {
      showToast(`No se pudo guardar: ${getErrorMessage(err)}`, "error");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div
      role="group"
      aria-label="Acciones rápidas"
      className="flex flex-wrap justify-center gap-2 sm:justify-start"
    >
      {TOGGLES.map((item) => {
        const on = mine?.[item.field] ?? false;
        return (
          <RoundButton
            key={item.field}
            label={item.label}
            icon={item.icon(on)}
            on={on}
            pressed={on}
            busy={busy === item.field}
            onClick={() => toggle(item.field)}
          />
        );
      })}
      <RoundButton
        label="Agregar a lista"
        icon={<ListPlusIcon className="size-6" />}
        onClick={() => setAddingToList(true)}
      />
      <RoundButton
        label="Compartir"
        icon={<ShareIcon className="size-6" />}
        onClick={() => share(`${titleName} en CineBox`)}
      />
      {addingToList && (
        <AddToListModal
          titleId={titleId}
          titleName={titleName}
          onClose={() => setAddingToList(false)}
        />
      )}
    </div>
  );
};
