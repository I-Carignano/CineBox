// Proveedor de toasts + la pila donde se dibujan (abajo a la derecha; abajo y a todo el ancho en celular).
// Cada toast se va solo a los 4 s o con la ✕. La pila es una región aria-live: el lector de pantalla
// lee cada aviso nuevo sin mover el foco. Éxito = borde dorado; error = borde rojo.
import { useCallback, useMemo, useRef, useState, type ReactNode } from "react";
import { ToastContext, type Toast, type ToastVariant } from "../../lib/toast";

const DURATION_MS = 4000;

const VARIANT_CLASSES: Record<ToastVariant, string> = {
  success: "border-gold/60",
  error: "border-danger/60",
};

const VARIANT_ICONS: Record<ToastVariant, ReactNode> = {
  success: <span className="text-gold">✓</span>,
  error: <span className="text-red-400">!</span>,
};

export const ToastProvider = ({ children }: { children: ReactNode }) => {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id: number) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const showToast = useCallback(
    (message: string, variant: ToastVariant = "success") => {
      const id = nextId.current++;
      setToasts((current) => [...current, { id, message, variant }]);
      setTimeout(() => dismiss(id), DURATION_MS);
    },
    [dismiss],
  );

  const value = useMemo(() => ({ showToast }), [showToast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-4 bottom-4 z-50 flex flex-col items-stretch gap-2 sm:inset-x-auto sm:right-4 sm:w-80"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            role={toast.variant === "error" ? "alert" : "status"}
            className={`pointer-events-auto flex items-start gap-3 rounded-xl border bg-surface-2 px-4 py-3 text-sm text-text shadow-xl ${VARIANT_CLASSES[toast.variant]}`}
          >
            <span aria-hidden="true" className="font-bold">
              {VARIANT_ICONS[toast.variant]}
            </span>
            <p className="flex-1">{toast.message}</p>
            <button
              type="button"
              onClick={() => dismiss(toast.id)}
              aria-label="Cerrar aviso"
              className="text-muted hover:text-text"
            >
              ✕
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
};
