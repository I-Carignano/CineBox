// Tarjeta grande del Modo deslizar (F10, DF52): póster con título, año, tipo y género. Toda la tarjeta es un link
// al detalle y además se arrastra con el dedo o el mouse, a cualquier costado, para pasar a la siguiente. Con prefers-reduced-motion no gira ni
// anima; solo sigue al dedo.
import { useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { Link } from "react-router";
import { dragDirection, SWIPE_DISTANCE, type Direction } from "../lib/swipe";
import { prefersReducedMotion } from "../lib/motion";
import { GENRE_LABELS, TYPE_LABELS } from "../lib/titles";
import type { HomeCard } from "../types/home";
import { Poster } from "./ui/Poster";

// Cuánto hay que moverse para que deje de ser un toque.
const TAP_SLOP = 8;

// Cómo sale la tarjeta para cada lado.
const LEAVING: Record<Direction, CSSProperties> = {
  right: { transform: "translateX(130%) rotate(14deg)", opacity: 0 },
  left: { transform: "translateX(-130%) rotate(-14deg)", opacity: 0 },
};

// Dónde aparece el cartel mientras se arrastra: del lado contrario al movimiento, para que se vea.
const STAMP_POSITION: Record<Direction, string> = {
  right: "top-4 left-4",
  left: "top-4 right-4",
};

interface SwipeCardProps {
  card: HomeCard;
  // Ruta a la que vuelve el "Volver" del detalle
  from: string;
  // El lado hacia el que está saliendo, o null
  leaving: Direction | null;
  onSwipe: (direction: Direction) => void;
}

export const SwipeCard = ({ card, from, leaving, onSwipe }: SwipeCardProps) => {
  const start = useRef<{ x: number; y: number } | null>(null);
  const dragged = useRef(false);
  const [offset, setOffset] = useState<{ x: number; y: number } | null>(null);

  const reset = () => {
    start.current = null;
    setOffset(null);
  };

  const handlePointerDown = (event: PointerEvent<HTMLAnchorElement>) => {
    if (event.button !== 0 || leaving) return;
    start.current = { x: event.clientX, y: event.clientY };
    dragged.current = false;
  };

  const handlePointerMove = (event: PointerEvent<HTMLAnchorElement>) => {
    if (!start.current) return;
    const x = event.clientX - start.current.x;
    const y = event.clientY - start.current.y;
    if (!dragged.current) {
      if (Math.hypot(x, y) < TAP_SLOP) return;
      dragged.current = true;
      // Desde acá es un arrastre: se sigue al puntero aunque salga de la tarjeta.
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    setOffset({ x, y });
  };

  const handlePointerUp = (event: PointerEvent<HTMLAnchorElement>) => {
    if (!start.current) return;
    const direction = dragged.current
      ? dragDirection(event.clientX - start.current.x, event.clientY - start.current.y)
      : null;
    // Las dos cosas en el mismo render: si hay animación de salida, arranca desde donde se soltó.
    reset();
    if (direction) onSwipe(direction);
  };

  const rotate = offset && !prefersReducedMotion() ? offset.x / 20 : 0;
  let style: CSSProperties = {};
  if (leaving) style = LEAVING[leaving];
  else if (offset)
    style = { transform: `translate(${offset.x}px, ${offset.y}px) rotate(${rotate}deg)` };

  // El cartel aparece de a poco mientras se arrastra y queda pleno cuando soltar ya cuenta.
  const stamp = offset && !leaving ? dragDirection(offset.x, offset.y, TAP_SLOP) : null;
  const stampOpacity = offset ? Math.min(1, Math.abs(offset.x) / SWIPE_DISTANCE) : 0;
  const details = [card.year, TYPE_LABELS[card.type], card.genre && GENRE_LABELS[card.genre]]
    .filter(Boolean)
    .join(" · ");

  return (
    <Link
      to={`/titulos/${card.id}`}
      state={{ from }}
      draggable={false}
      onDragStart={(event) => event.preventDefault()}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={reset}
      // Soltar después de arrastrar no abre el detalle (detail 0 = Enter con el teclado, ese sí).
      onClick={(event) => {
        if (dragged.current && event.detail !== 0) event.preventDefault();
      }}
      style={style}
      // touch-pan-y: de costado es un gesto; para arriba y abajo la página scrollea normal.
      className={`absolute inset-0 block cursor-grab touch-pan-y overflow-hidden rounded-2xl border border-border bg-surface select-none ${
        offset && !leaving
          ? "cursor-grabbing"
          : "motion-safe:transition-[transform,opacity] motion-safe:duration-200"
      }`}
    >
      <Poster
        title={card.title}
        src={card.posterUrl ?? undefined}
        placeholder={TYPE_LABELS[card.type]}
        className="pointer-events-none size-full rounded-none"
      />
      <span className="absolute inset-x-0 bottom-0 flex flex-col gap-1 bg-linear-to-t from-black via-black/80 to-transparent px-4 pt-12 pb-4">
        <span className="line-clamp-2 font-display text-xl font-semibold">{card.title}</span>
        <span className="text-sm text-text/80">{details}</span>
        <span className="sr-only">Ver el detalle</span>
      </span>
      {stamp && (
        <span
          aria-hidden="true"
          style={{ opacity: stampOpacity }}
          className={`absolute rounded-lg border-2 border-gold bg-black/80 px-3 py-1 text-sm font-bold whitespace-nowrap text-gold uppercase ${STAMP_POSITION[stamp]}`}
        >
          Siguiente
        </span>
      )}
    </Link>
  );
};
