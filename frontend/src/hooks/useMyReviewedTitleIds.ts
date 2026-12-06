// Ids de los títulos de los que el usuario logueado ya tiene una calificación (DF62): el selector de títulos de una
// reseña los marca "Ya reseñado" para avisar antes de chocar con el 409. Pide /calificaciones/mias de a 50 (el
// máximo del backend) hasta traerlas todas. Mientras carga, o si falla, devuelve un conjunto vacío: el aviso es una
// ayuda, no bloquea nada.
import { useEffect, useState } from "react";
import { useLazyGetMyRatingsQuery } from "../store/api";

const PAGE_SIZE = 50;
// Tope de seguridad (500 calificaciones).
const MAX_PAGES = 10;

export const useMyReviewedTitleIds = (skip = false): ReadonlySet<string> => {
  const [ids, setIds] = useState<ReadonlySet<string>>(new Set());
  const [load] = useLazyGetMyRatingsQuery();

  useEffect(() => {
    if (skip) return;
    let cancelled = false;
    (async () => {
      const found = new Set<string>();
      let page = 1;
      let totalPages = 1;
      while (page <= totalPages && page <= MAX_PAGES) {
        // preferCacheValue = false: siempre lo último (puede haber calificado algo hace un rato).
        const result = await load({ page, limit: PAGE_SIZE }, false).unwrap();
        for (const rating of result.data) found.add(rating.titleId);
        totalPages = result.meta.totalPages;
        page += 1;
      }
      if (!cancelled) setIds(found);
    })().catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [skip, load]);

  return ids;
};
