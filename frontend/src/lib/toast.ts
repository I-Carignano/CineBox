// Contexto de los toasts (avisos cortos que se van solos, ej.: "Calificación guardada"). Va separado del
// componente Toaster porque un archivo de componentes solo debería exportar componentes (fast refresh).
// Es estado de UI efímero: no va en Redux ni en la URL.
import { createContext } from "react";

export type ToastVariant = "success" | "error";

export interface Toast {
  id: number;
  message: string;
  variant: ToastVariant;
}

export interface ToastContextValue {
  showToast: (message: string, variant?: ToastVariant) => void;
}

export const ToastContext = createContext<ToastContextValue | null>(null);
