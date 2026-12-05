// Para los botones "Volver" (DF50): vuelve atrás en el historial, así se recupera la página como estaba. Si se
// entró directo (link compartido, otra pestaña) no hay atrás dentro de la app: va a `fallback`.
import { useNavigate } from "react-router";

export const useGoBack = (fallback: string) => {
  const navigate = useNavigate();

  return () => {
    // React Router guarda en history.state.idx la posición dentro de la app (0 = la primera).
    const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0;
    if (idx > 0) navigate(-1);
    else navigate(fallback);
  };
};
