// Bloque gris que late mientras algo carga. Es decorativo (aria-hidden): el "Cargando..." para lectores
// de pantalla lo pone quien lo usa, con un role="status". Sin animación si el sistema pide menos movimiento.
// data-skeleton: al volver atrás, el scroll espera a que no quede ninguno (hooks/useScrollMemory).
interface SkeletonProps {
  className?: string;
}

export const Skeleton = ({ className = "" }: SkeletonProps) => (
  <div
    aria-hidden="true"
    data-skeleton=""
    className={`rounded-md bg-surface-2 motion-safe:animate-pulse ${className}`}
  />
);
