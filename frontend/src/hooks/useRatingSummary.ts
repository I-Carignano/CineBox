// Resumen de calificaciones de un título (season null) o de una temporada, más `mia` (la propia).
// Lo usan varios bloques de la misma página (Datos, Tu calificación, Calificaciones de la comunidad): RTK Query
// comparte la entrada de caché y no repite el pedido.
// refetchOnMountOrArgChange: `mia` depende de quién mira; al entrar o salir de la sesión la página se vuelve a
// montar y así no queda el resumen cacheado de antes.
import { useGetRatingSummaryQuery } from "../store/api";

export const useRatingSummary = (titleId: string, season: number | null) =>
  useGetRatingSummaryQuery({ titleId, season }, { refetchOnMountOrArgChange: true });
