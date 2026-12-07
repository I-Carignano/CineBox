// Estrenos populares para el carrusel del inicio (F9, DF47): lo más popular de TMDB entre lo estrenado en los últimos
// 90 días (películas por fecha de estreno, series por primera emisión). Devuelve ids de nuestros títulos, primero las
// películas y después las series, cada grupo en orden de popularidad; el intercalado lo hace home.service. La
// importación, la caché de 1 hora y el timeout están en tmdb-id-cache.
// (El Modo deslizar dejó de importar estrenos en DF70: su mazo sale del catálogo que ya hay.)
import * as tmdb from "./tmdb.client.js";
import { getCachedIds, importRefs, LoadedIds, TmdbRef } from "./tmdb-id-cache.js";
import { TITLE_TYPES, TitleType } from "../schemas/title.schema.js";

// Si en 90 días no se llega al mínimo, se amplía el rango antes de caer al respaldo.
const RANGES_DAYS = [90, 180, 365];
const MIN_TOTAL = 6; // las tarjetas del carrusel
// Candidatos por tipo: más que los que se muestran, para cubrir los que el admin haya dado de baja.
const PER_TYPE = 10;

const isoDay = (daysAgo: number) =>
  new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

// Hasta `count` de un tipo, sin adultos y solo con imagen de fondo y sinopsis en es-MX. Si la primera página
// (20 resultados) no alcanza, se pide la segunda.
async function releaseRefs(type: TitleType, days: number, count = PER_TYPE): Promise<TmdbRef[]> {
  const kind = type === "movie" ? "movie" : "tv";
  const ids = new Set<number>();

  for (let page = 1; page <= 2 && ids.size < count; page++) {
    const { results, total_pages } = await tmdb.discoverReleases(
      kind,
      isoDay(days),
      isoDay(0),
      page,
    );
    for (const item of results) {
      if (!item.adult && item.backdrop_path && item.overview?.trim()) ids.add(item.id);
    }
    if (page >= total_pages) break;
  }
  return [...ids].slice(0, count).map((tmdbId) => ({ type, tmdbId }));
}

async function fetchReleases(types: readonly TitleType[]): Promise<LoadedIds> {
  let refs: TmdbRef[] = [];
  for (const days of RANGES_DAYS) {
    refs = (await Promise.all(types.map((type) => releaseRefs(type, days)))).flat();
    if (refs.length >= MIN_TOTAL) break;
  }
  return importRefs(refs);
}

export function getTmdbReleaseIds(type: TitleType | "all"): Promise<string[]> {
  return getCachedIds(`releases:${type}`, () =>
    fetchReleases(type === "all" ? TITLE_TYPES : [type]),
  );
}
