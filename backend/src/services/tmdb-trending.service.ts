// Tendencias de TMDB (F9, DF46): devuelve ids de nuestros títulos en el orden de TMDB. La importación, la caché y el
// timeout están en tmdb-id-cache. Desde DF47 el carrusel usa los estrenos (tmdb-releases.service); esto queda hasta
// que el front deje de llamar a /api/inicio/tmdb-tendencias.
import * as tmdb from "./tmdb.client.js";
import { getCachedIds, importRefs, TmdbRef } from "./tmdb-id-cache.js";
import { itemType } from "./tmdb.service.js";
import type { TitleType } from "../schemas/title.schema.js";

export type TrendingWindow = "day" | "week";

const SIZE = 20;

// Hasta 20 (tipo, tmdbId) sin repetir. En "all" se descartan las personas; si por eso faltan, se pide la página 2.
async function trendingRefs(window: TrendingWindow, type: TitleType | "all"): Promise<TmdbRef[]> {
  const kind = type === "series" ? "tv" : type;
  const refs = new Map<string, TmdbRef>();

  for (let page = 1; page <= 2 && refs.size < SIZE; page++) {
    const { results, total_pages } = await tmdb.getTrending(kind, window, page);
    for (const item of results) {
      const found = itemType(item, type);
      if (found && !item.adult) refs.set(`${found}:${item.id}`, { type: found, tmdbId: item.id });
    }
    if (page >= total_pages) break;
  }
  return [...refs.values()].slice(0, SIZE);
}

export function getTmdbTrendingIds(window: TrendingWindow, type: TitleType | "all"): Promise<string[]> {
  return getCachedIds(`trending:${window}:${type}`, async () => importRefs(await trendingRefs(window, type)));
}
