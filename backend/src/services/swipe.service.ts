// Modo deslizar (F10, DF51): arma el próximo lote de tarjetas. No sabe de HTTP ni consulta Mongo: junta lo que ya
// saben hacer los services. Sobre todo estrenos: primero lo de los últimos 3 meses, después lo del último año y,
// solo si no alcanza, rangos más viejos. Dentro de cada rango, por popularidad e intercalando películas y series.
// No guarda nada: cada marca es una calificación (PUT /api/calificaciones/titulo/:titleId) y lo que se pasa sin marcar
// llega en `skippedIds` para no repetirlo (DF53).
import { TITLE_TYPES, TitleType } from "../schemas/title.schema.js";
import { HomeCard, interleave, toCard } from "./home.service.js";
import { listTitleIdsInListsOf } from "./lists.service.js";
import { listSwipedTitleIds } from "./ratings.service.js";
import { findDeckTitles, TitleLean } from "./titles.service.js";
import { importDeckReleases } from "./tmdb-releases.service.js";

// En días hacia atrás desde hoy; null = todo el catálogo.
const RANGES_DAYS = [90, 365, 3 * 365, null];

export interface SwipeDeck {
  data: HomeCard[];
  meta: { rangeDays: number | null }; // el rango más amplio que hizo falta (null = todo el catálogo)
}

export async function getDeck(
  userId: string,
  type: TitleType | "all",
  limit: number,
  skippedIds: string[] = [],
): Promise<SwipeDeck> {
  // Trae al catálogo los estrenos que falten. Si TMDB falla o tarda, el mazo sale igual con lo que ya hay.
  await importDeckReleases(type);

  const [swiped, listed] = await Promise.all([
    listSwipedTitleIds(userId),
    listTitleIdsInListsOf(userId),
  ]);
  const excluded = [...new Set([...swiped, ...listed, ...skippedIds])];
  const types = type === "all" ? TITLE_TYPES : [type];

  const deck: TitleLean[] = [];
  let rangeDays: number | null = null;
  for (const days of RANGES_DAYS) {
    rangeDays = days;
    const since = days === null ? null : new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    // Lo que ya entró por un rango más nuevo no se repite.
    const excludeIds = [...excluded, ...deck.map((title) => String(title._id))];
    const found = await Promise.all(
      types.map((one) =>
        findDeckTitles({ type: one, since, excludeIds, limit: limit - deck.length }),
      ),
    );
    deck.push(...interleave(found.flat()).slice(0, limit - deck.length));
    if (deck.length >= limit) break;
  }

  return { data: deck.map(toCard), meta: { rangeDays } };
}
