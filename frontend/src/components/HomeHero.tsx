// Carrusel grande del inicio (F9, DF47), estilo Glynbox: los estrenos populares a todo el ancho, uno por pantalla,
// con flechas y puntos. Si el proveedor falló, el backend manda las destacadas y se ve igual. Sin nada para mostrar,
// no se dibuja.
// Se mueve con el dedo (scroll snap), con las flechas, con los puntos y con ← → del teclado. No avanza solo. Los
// títulos que no se ven quedan `inert`: ni reciben foco ni los lee el lector de pantalla.
import { useRef, useState, type KeyboardEvent } from "react";
import { useStripMemory } from "../hooks/useScrollMemory";
import { getErrorMessage } from "../lib/api";
import { useGetHomeReleasesQuery } from "../store/api";
import type { HomeCard } from "../types/home";
import { HeroSlide } from "./HeroSlide";
import { ErrorState } from "./ui/ErrorState";
import { ChevronLeftIcon, ChevronRightIcon } from "./ui/icons";
import { Skeleton } from "./ui/Skeleton";

const HEIGHT = "h-[min(72svh,32rem)] min-h-[28rem] md:h-[min(75vh,45rem)] md:min-h-[30rem]";

// En celular van arriba, donde no tapan el texto; desde md, al medio.
const arrowClass =
  "absolute top-[22%] z-10 flex size-10 items-center justify-center rounded-full border border-white/20 bg-bg/60 text-text backdrop-blur-sm transition hover:border-gold hover:text-gold md:top-1/2 md:size-12 md:-translate-y-1/2";

const HeroCarousel = ({ cards, from }: { cards: HomeCard[]; from: string }) => {
  const sectionRef = useRef<HTMLElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  // Al volver atrás queda en el título que se estaba mirando.
  const savePosition = useStripMemory(trackRef, "destacados");
  const [index, setIndex] = useState(0);
  const count = cards.length;
  // Si la lista se achica (una baja del admin), el índice no puede quedar afuera.
  const active = Math.min(index, count - 1);

  // Da la vuelta: del último pasa al primero y al revés.
  const goTo = (next: number) => {
    const track = trackRef.current;
    if (!track) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    track.scrollTo({
      left: ((next + count) % count) * track.clientWidth,
      behavior: reduced ? "auto" : "smooth",
    });
  };

  const handleScroll = () => {
    const track = trackRef.current;
    if (track?.clientWidth) setIndex(Math.round(track.scrollLeft / track.clientWidth));
    savePosition();
  };

  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    // Si el foco estaba en un botón del título que se va, pasa al carrusel para no perderse.
    if (trackRef.current?.contains(document.activeElement)) {
      sectionRef.current?.focus({ preventScroll: true });
    }
    goTo(active + (event.key === "ArrowRight" ? 1 : -1));
  };

  return (
    <section
      ref={sectionRef}
      aria-label="Títulos destacados"
      aria-roledescription="carrusel"
      tabIndex={0}
      onKeyDown={handleKeyDown}
      className={`relative focus-visible:-outline-offset-4 ${HEIGHT}`}
    >
      <div
        ref={trackRef}
        onScroll={handleScroll}
        className="flex size-full snap-x snap-mandatory [scrollbar-width:none] overflow-x-auto"
      >
        {cards.map((card, position) => (
          <div
            key={card.id}
            role="group"
            aria-roledescription="diapositiva"
            aria-label={`${position + 1} de ${count}`}
            inert={position !== active}
            className="size-full shrink-0 snap-start"
          >
            <HeroSlide
              card={card}
              from={from}
              active={position === active}
              first={position === 0}
            />
          </div>
        ))}
      </div>

      {count > 1 && (
        <>
          <button
            type="button"
            aria-label="Título anterior"
            onClick={() => goTo(active - 1)}
            className={`${arrowClass} left-2 md:left-4`}
          >
            <ChevronLeftIcon />
          </button>
          <button
            type="button"
            aria-label="Título siguiente"
            onClick={() => goTo(active + 1)}
            className={`${arrowClass} right-2 md:right-4`}
          >
            <ChevronRightIcon />
          </button>
          <div className="absolute inset-x-0 bottom-2 flex justify-center md:bottom-4">
            {cards.map((card, position) => (
              <button
                key={card.id}
                type="button"
                onClick={() => goTo(position)}
                aria-label={`Ir al ${position + 1} de ${count}: ${card.title}`}
                aria-current={position === active ? "true" : undefined}
                className="flex h-6 min-w-6 items-center justify-center rounded px-1"
              >
                <span
                  className={`h-2 rounded-full transition-all ${position === active ? "w-6 bg-gold" : "w-2 bg-white/30"}`}
                />
              </button>
            ))}
          </div>
        </>
      )}
      <p aria-live="polite" className="sr-only">
        {`${active + 1} de ${count}: ${cards[active].title}`}
      </p>
    </section>
  );
};

export const HomeHero = ({ from }: { from: string }) => {
  const { data, error, isFetching, refetch } = useGetHomeReleasesQuery();

  if (data) return data.data.length > 0 ? <HeroCarousel cards={data.data} from={from} /> : null;
  if (error) {
    return (
      <div className="mx-auto w-full max-w-7xl px-4 pt-4 sm:px-6 sm:pt-6">
        <ErrorState message={getErrorMessage(error)} onRetry={refetch} retrying={isFetching} />
      </div>
    );
  }
  return (
    <div>
      <p role="status" className="sr-only">
        Cargando destacados...
      </p>
      <Skeleton className={`rounded-none ${HEIGHT}`} />
    </div>
  );
};
