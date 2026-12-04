// Piezas comunes de las secciones del inicio (F9): el encabezado (título, bajada y controles) y la tira de títulos
// con sus estados. Cada sección tiene su propia query: carga con skeleton, falla con "Reintentar" y no toca al resto.
import type { ReactNode } from "react";
import { getErrorMessage } from "../lib/api";
import type { Title } from "../types/title";
import { TitleCard, TitleCardSkeleton } from "./TitleCard";
import { Carousel } from "./ui/Carousel";
import { ErrorState } from "./ui/ErrorState";
import { SectionTitle } from "./ui/SectionTitle";

interface HomeSectionProps {
  title: string;
  subtitle?: string;
  // Chips o selector a la derecha del título
  controls?: ReactNode;
  children: ReactNode;
}

export const HomeSection = ({ title, subtitle, controls, children }: HomeSectionProps) => (
  <section aria-label={title} className="flex flex-col gap-3">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-col gap-1">
        <SectionTitle title={title} />
        {subtitle && <p className="text-sm text-muted">{subtitle}</p>}
      </div>
      {controls}
    </div>
    {children}
  </section>
);

export const TitleRowSkeleton = ({ label }: { label: string }) => (
  <div>
    <p role="status" className="sr-only">
      Cargando {label}...
    </p>
    <div className="flex gap-3 overflow-hidden">
      {Array.from({ length: 8 }, (_, index) => (
        <div key={index} className="w-36 shrink-0 sm:w-40">
          <TitleCardSkeleton />
        </div>
      ))}
    </div>
  </div>
);

interface TitleRowProps {
  // Nombre del carrusel
  label: string;
  // undefined mientras no llegó lo que se pidió
  titles: Title[] | undefined;
  error: unknown;
  retrying: boolean;
  onRetry: () => void;
  // Ruta a la que vuelve el "Volver" del detalle
  from: string;
  // Qué mostrar si llega sin títulos
  empty: ReactNode;
}

export const TitleRow = ({
  label,
  titles,
  error,
  retrying,
  onRetry,
  from,
  empty,
}: TitleRowProps) => {
  if (!titles) {
    return error ? (
      <ErrorState message={getErrorMessage(error)} onRetry={onRetry} retrying={retrying} />
    ) : (
      <TitleRowSkeleton label={label} />
    );
  }
  if (titles.length === 0) return empty;

  return (
    <Carousel label={label}>
      {titles.map((title) => (
        <TitleCard key={title._id} title={title} from={from} />
      ))}
    </Carousel>
  );
};
