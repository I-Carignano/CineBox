// Envoltorio de las pantallas que se cargan bajo demanda (React.lazy, ver router/index.tsx): mientras baja el
// archivo de la pantalla se muestra un esqueleto con role="status". El Layout (header y footer) queda en pantalla.
import { Suspense, type ReactNode } from "react";
import { Skeleton } from "../components/ui/Skeleton";

export const LazyPage = ({ children }: { children: ReactNode }) => (
  <Suspense
    fallback={
      <div role="status" className="flex flex-col gap-4">
        <span className="sr-only">Cargando...</span>
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-64 w-full" />
      </div>
    }
  >
    {children}
  </Suspense>
);
