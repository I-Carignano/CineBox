// const { showToast } = useToast(); showToast("Calificación guardada"); showToast("No se pudo...", "error")
import { useContext } from "react";
import { ToastContext, type ToastContextValue } from "../lib/toast";

export const useToast = (): ToastContextValue => {
  const context = useContext(ToastContext);
  if (!context) throw new Error("useToast tiene que usarse dentro de <ToastProvider>");
  return context;
};
