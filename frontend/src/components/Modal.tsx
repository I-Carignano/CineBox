// Diálogo modal reutilizable (estilo MessageBox): fondo oscuro que cubre la pantalla, caja centrada.
// Usa el <dialog> nativo con showModal(): el navegador ya se encarga de Escape, del foco dentro de la caja
// y de bloquear lo de atrás. Se cierra con Escape, con click afuera o con el botón Cancelar que ponga el hijo.
// Se monta SOLO mientras está abierto (el padre lo renderiza condicionalmente).
// variant="sheet" (menú del perfil, F7): en celular sube desde abajo y ocupa todo el ancho (como un "bottom sheet");
// desde 640 px es una caja centrada igual que las demás. El título queda solo para lectores de pantalla.
// variant="full" (selector de títulos, DF62): en celular ocupa TODA la pantalla; desde 640 px, una caja grande casi
// a pantalla completa. El contenido arma su propio encabezado, zona con scroll y pie (el modal solo da el marco).
import { useEffect, useId, useRef, type ReactNode } from "react";

interface ModalProps {
  title: string;
  onClose: () => void;
  children: ReactNode;
  // false mientras hay una operación en curso: Escape y click afuera no cierran.
  dismissible?: boolean;
  size?: "sm" | "lg";
  variant?: "center" | "sheet" | "full";
}

export const Modal = ({
  title,
  onClose,
  children,
  dismissible = true,
  size = "sm",
  variant = "center",
}: ModalProps) => {
  const sheet = variant === "sheet";
  const full = variant === "full";
  const dialogRef = useRef<HTMLDialogElement>(null);
  // id propio: puede haber dos modales a la vez (ej.: la confirmación arriba del panel de sesiones).
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    // Quién tenía el foco antes de abrir (el botón que abrió el modal): al cerrar vuelve ahí. El navegador no
    // lo hace solo porque el <dialog> se saca del DOM antes de cerrarse.
    const opener = document.activeElement;
    dialog.showModal();
    // Que no se pueda scrollear la página de atrás mientras el modal está abierto.
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
      if (dialog.open) dialog.close();
      // Si el botón ya no existe (ej.: "Cerrar todas" desaparece cuando no queda nada por cerrar), no se fuerza.
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      // Escape: el navegador dispara "cancel". Se frena para que el cierre lo decida el padre.
      onCancel={(event) => {
        // Con un modal adentro de otro, React propaga el evento por el árbol de componentes: el Escape es del
        // de arriba (el que lo recibió), este no se cierra.
        if (event.target !== event.currentTarget) return;
        event.preventDefault();
        if (dismissible) onClose();
      }}
      // El click en el fondo oscuro llega al <dialog> mismo (el contenido está en el div de adentro).
      onClick={(event) => {
        if (event.target === event.currentTarget && dismissible) onClose();
      }}
      className={`border border-border bg-surface p-0 text-text shadow-xl backdrop:bg-black/70 ${
        full
          ? "m-0 h-dvh max-h-none w-full max-w-none overflow-hidden rounded-none border-0 open:flex open:flex-col sm:m-auto sm:h-[92dvh] sm:w-[calc(100%-3rem)] sm:max-w-6xl sm:rounded-xl sm:border"
          : `max-h-[90vh] overflow-y-auto ${
              sheet
                ? "mt-auto mb-0 w-full max-w-lg rounded-t-2xl border-b-0 sm:m-auto sm:max-w-sm sm:rounded-2xl sm:border-b"
                : `m-auto w-[calc(100%-2rem)] rounded-xl ${size === "lg" ? "max-w-2xl" : "max-w-md"}`
            }`
      }`}
    >
      <div
        className={
          full
            ? "flex min-h-0 flex-1 flex-col"
            : sheet
              ? "p-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] sm:p-2"
              : "p-4 sm:p-6"
        }
      >
        {sheet && (
          <div
            aria-hidden="true"
            className="mx-auto mt-1 mb-2 h-1 w-10 rounded-full bg-border sm:hidden"
          />
        )}
        <h2 id={titleId} className={sheet || full ? "sr-only" : "mb-4 text-lg font-semibold"}>
          {title}
        </h2>
        {children}
      </div>
    </dialog>
  );
};
