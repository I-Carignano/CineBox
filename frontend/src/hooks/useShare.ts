// Compartir la página actual: la hoja nativa del celular (navigator.share) y, si no existe, copia el link y avisa
// con un toast. Lo usan el detalle de un título y el de una lista.
import { useToast } from "./useToast";

export const useShare = () => {
  const { showToast } = useToast();

  return async (title: string) => {
    const url = window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({ title, url });
      } catch (err) {
        // Cerrar la hoja de compartir no es un error.
        if (!(err instanceof DOMException && err.name === "AbortError")) {
          showToast("No se pudo compartir.", "error");
        }
      }
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      showToast("Copiamos el link al portapapeles.");
    } catch {
      showToast("No se pudo copiar el link.", "error");
    }
  };
};
