// Carrusel horizontal (DISENO §4): en mobile se desliza con el dedo y frena en cada ítem (scroll snap);
// en desktop suma flechas que corren casi un ancho de pantalla. Cada hijo es un ítem de la lista.
// Con `dots` (carrusel grande del inicio, un ítem por pantalla) suma un punto por ítem y oculta la barra.
import { Children, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronLeftIcon, ChevronRightIcon } from "./icons";

interface CarouselProps {
  // Nombre accesible del carrusel (ej.: "Tendencias")
  label: string;
  children: ReactNode;
  // Ancho de cada ítem
  itemClassName?: string;
  // Puntos abajo para ver dónde se está y saltar a un ítem
  dots?: boolean;
}

const arrowClass =
  "absolute top-1/2 z-10 hidden -translate-y-1/2 rounded-full border border-border bg-surface/90 p-2 text-text shadow transition hover:text-gold disabled:pointer-events-none disabled:opacity-0 md:flex";

export const Carousel = ({
  label,
  children,
  itemClassName = "w-36 sm:w-40",
  dots = false,
}: CarouselProps) => {
  const listRef = useRef<HTMLUListElement>(null);
  const [canPrev, setCanPrev] = useState(false);
  const [canNext, setCanNext] = useState(false);
  const [active, setActive] = useState(0);
  const count = Children.count(children);

  // Las flechas se apagan en los extremos. El punto activo es el ítem más cercano al borde izquierdo.
  const updateArrows = useCallback(() => {
    const list = listRef.current;
    if (!list) return;
    setCanPrev(list.scrollLeft > 0);
    setCanNext(list.scrollLeft + list.clientWidth < list.scrollWidth - 1);
    const items = Array.from(list.children) as HTMLElement[];
    const distance = (item: HTMLElement) =>
      Math.abs(item.offsetLeft - items[0].offsetLeft - list.scrollLeft);
    setActive(
      items.reduce(
        (best, item, index) => (distance(item) < distance(items[best]) ? index : best),
        0,
      ),
    );
  }, []);

  useEffect(() => {
    updateArrows();
    window.addEventListener("resize", updateArrows);
    return () => window.removeEventListener("resize", updateArrows);
  }, [updateArrows, children]);

  const behavior = (): ScrollBehavior =>
    window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";

  const scroll = (direction: 1 | -1) => {
    const list = listRef.current;
    if (!list) return;
    list.scrollBy({ left: direction * list.clientWidth * 0.8, behavior: behavior() });
  };

  const goTo = (index: number) => {
    const list = listRef.current;
    const items = list?.children as HTMLCollectionOf<HTMLElement> | undefined;
    if (!list || !items?.[index]) return;
    list.scrollTo({ left: items[index].offsetLeft - items[0].offsetLeft, behavior: behavior() });
  };

  return (
    <section aria-label={label} aria-roledescription="carrusel">
      {/* Las flechas se centran sobre la tira, sin contar los puntos. */}
      <div className="relative">
        <button
          type="button"
          aria-label="Anteriores"
          onClick={() => scroll(-1)}
          disabled={!canPrev}
          className={`${arrowClass} -left-3`}
        >
          <ChevronLeftIcon />
        </button>
        <ul
          ref={listRef}
          onScroll={updateArrows}
          className={`flex snap-x snap-mandatory gap-3 overflow-x-auto ${dots ? "[scrollbar-width:none]" : "[scrollbar-width:thin] pb-2"}`}
        >
          {Children.toArray(children).map((child, index) => (
            <li key={index} className={`shrink-0 snap-start ${itemClassName}`}>
              {child}
            </li>
          ))}
        </ul>
        <button
          type="button"
          aria-label="Siguientes"
          onClick={() => scroll(1)}
          disabled={!canNext}
          className={`${arrowClass} -right-3`}
        >
          <ChevronRightIcon />
        </button>
      </div>

      {dots && count > 1 && (
        <div className="mt-2 flex justify-center">
          {Array.from({ length: count }, (_, index) => (
            <button
              key={index}
              type="button"
              onClick={() => goTo(index)}
              aria-label={`Ir al ${index + 1} de ${count}`}
              aria-current={index === active ? "true" : undefined}
              className="flex h-6 min-w-5 items-center justify-center rounded px-1"
            >
              <span
                className={`h-2 rounded-full transition-all ${index === active ? "w-6 bg-gold" : "w-2 bg-border"}`}
              />
            </button>
          ))}
        </div>
      )}
    </section>
  );
};
