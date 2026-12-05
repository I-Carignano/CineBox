// Botones del Modo deslizar (F10, DF52), debajo de la tarjeta. Arriba, lo que se marca en el título (se prenden y se
// apagan, teclas 1 a 4); abajo, cómo moverse por las tarjetas.
import type { ReactNode } from "react";
import { MARK_BUTTONS, type MarkButton } from "../lib/swipe";
import type { Rating } from "../types/rating";
import {
  BookmarkIcon,
  ChevronRightIcon,
  EyeIcon,
  HeartIcon,
  ListPlusIcon,
  UndoIcon,
} from "./ui/icons";

const MARKS: Record<MarkButton, { label: string; icon: (on: boolean) => ReactNode }> = {
  watched: { label: "Ya la vi", icon: (on) => <EyeIcon filled={on} /> },
  watchlist: { label: "Quiero verla", icon: (on) => <BookmarkIcon filled={on} /> },
  liked: { label: "Me gusta", icon: (on) => <HeartIcon filled={on} /> },
  list: { label: "Agregar a lista", icon: () => <ListPlusIcon className="size-5" /> },
};

interface SwipeMarksProps {
  mia: Rating | null;
  inList: boolean;
  disabled: boolean;
  onPress: (button: MarkButton) => void;
}

export const SwipeMarks = ({ mia, inList, disabled, onPress }: SwipeMarksProps) => {
  const isOn: Record<MarkButton, boolean> = {
    watched: !!mia?.watched,
    watchlist: !!mia?.watchlist,
    liked: !!mia?.liked,
    list: inList,
  };

  return (
    <div role="group" aria-label="Marcar este título" className="grid w-full grid-cols-4 gap-1">
      {MARK_BUTTONS.map((button, index) => {
        const { label, icon } = MARKS[button];
        const on = isOn[button];
        const score = button === "watched" ? mia?.score : undefined;
        return (
          <button
            key={button}
            type="button"
            // "Agregar a lista" abre un diálogo: no es un interruptor, aunque se prenda.
            aria-pressed={button === "list" ? undefined : on}
            aria-haspopup={button === "list" ? "dialog" : undefined}
            aria-keyshortcuts={String(index + 1)}
            data-on={on}
            disabled={disabled}
            onClick={() => onPress(button)}
            className="group flex flex-col items-center gap-1 rounded-[10px] py-1 text-[11px] font-medium disabled:cursor-not-allowed disabled:opacity-50"
          >
            <span
              className={`flex size-11 items-center justify-center rounded-full border transition ${
                on
                  ? "border-gold bg-gold text-on-gold"
                  : "border-border bg-surface-2 text-text group-enabled:group-hover:border-gold"
              }`}
            >
              {icon(on)}
            </span>
            <span className={`whitespace-nowrap ${on ? "text-gold" : "text-muted"}`}>
              {label}
              {score ? ` ${score.toLocaleString("es-AR")}★` : ""}
              {button === "list" && on && <span className="sr-only"> (está en una lista)</span>}
            </span>
          </button>
        );
      })}
    </div>
  );
};

const moveClass =
  "flex min-h-14 items-center justify-center gap-2 rounded-xl px-3 font-semibold transition disabled:cursor-not-allowed disabled:opacity-50";

interface SwipeMovesProps {
  // Sin tarjeta o con una animación en curso no se puede pasar
  disabled: boolean;
  canGoBack: boolean;
  onBack: () => void;
  onNext: () => void;
}

// "Siguiente" es el principal: dorado y el doble de ancho.
export const SwipeMoves = ({ disabled, canGoBack, onBack, onNext }: SwipeMovesProps) => (
  <div role="group" aria-label="Pasar de tarjeta" className="grid w-full grid-cols-[1fr_2fr] gap-2">
    <button
      type="button"
      onClick={onBack}
      disabled={!canGoBack}
      aria-keyshortcuts="Z Backspace"
      className={`${moveClass} border border-border bg-surface text-text enabled:hover:border-gold`}
    >
      <UndoIcon className="size-5" />
      Deshacer
    </button>
    <button
      type="button"
      onClick={onNext}
      disabled={disabled}
      aria-keyshortcuts="ArrowRight ArrowLeft"
      className={`${moveClass} bg-gold text-on-gold enabled:hover:bg-gold-hover`}
    >
      Siguiente
      <ChevronRightIcon className="size-5" />
    </button>
  </div>
);
