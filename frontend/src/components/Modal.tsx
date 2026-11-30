// Diálogo modal reutilizable (estilo MessageBox): fondo oscuro que cubre la pantalla, caja centrada.
// Usa el <dialog> nativo con showModal(): el navegador ya se encarga de Escape, del foco dentro de la caja
// y de bloquear lo de atrás. Se cierra con Escape, con click afuera o con el botón Cancelar que ponga el hijo.
// Se monta SOLO mientras está abierto (el padre lo renderiza condicionalmente).
import { useEffect, useId, useRef, type ReactNode } from "react";

interface ModalProps {
  title: string;
  onClose: () => void;
  children: ReactNode;
  // false mientras hay una operación en curso: Escape y click afuera no cierran.
  dismissible?: boolean;
  size?: "sm" | "lg";
}

export const Modal = ({
  title,
  onClose,
  children,
  dismissible = true,
  size = "sm",
}: ModalProps) => {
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
      className={`m-auto max-h-[90vh] w-[calc(100%-2rem)] overflow-y-auto rounded-xl border border-border bg-surface p-0 text-text shadow-xl backdrop:bg-black/70 ${size === "lg" ? "max-w-2xl" : "max-w-md"}`}
    >
      <div className="p-4 sm:p-6">
        <h2 id={titleId} className="mb-4 text-lg font-semibold">
          {title}
        </h2>
        {children}
      </div>
    </dialog>
  );
};
