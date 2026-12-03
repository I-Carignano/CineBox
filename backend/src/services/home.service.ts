// Secciones de la home (F9, DF45). No sabe de HTTP ni consulta Mongo: junta lo que ya saben hacer los services de
// títulos, calificaciones y recomendaciones. Todas devuelven { data: títulos activos }.
// Las destacadas no están acá: son GET /api/titulos?featured=true.
import type { TitleType } from "../schemas/title.schema.js";
import { findTrendingTitles } from "./ratings.service.js";
import { recommendFor, Recommendations } from "./recommendations.service.js";
import { findPopularTitles, findTopTitles, TitleLean } from "./titles.service.js";

const TRENDING_DAYS = 7;

export interface HomeSection {
  data: TitleLean[];
}

export type HomeRecommended = HomeSection & Pick<Recommendations, "basedOn">;

export type HomeTrending = HomeSection & {
  // De los títulos de data, los primeros `fromRatings` salen de la semana y los últimos `filled` son relleno.
  meta: { days: number; fromRatings: number; filled: number };
};

// "Recomendado para vos": la misma regla que usa el asistente (recommendations.service).
export async function getRecommended(userId: string, type: TitleType | undefined, limit: number): Promise<HomeRecommended> {
  const { titles, basedOn } = await recommendFor(userId, type, limit);
  return { data: titles, basedOn };
}

// "Tendencias en CineBox": lo más puntuado de los últimos 7 días. Si no alcanza para llenar la sección, se completa
// detrás con los mejor puntuados de TMDB (sin repetir), así nunca queda vacía.
export async function getTrending(type: TitleType | undefined, limit: number): Promise<HomeTrending> {
  const since = new Date(Date.now() - TRENDING_DAYS * 24 * 60 * 60 * 1000);
  const rated = await findTrendingTitles(since, type, limit);

  const missing = limit - rated.length;
  // Con limit 0, Mongo no limita: por eso se pide relleno solo si falta.
  const filler =
    missing > 0 ? await findTopTitles({ excludeIds: rated.map((title) => String(title._id)), type, limit: missing }) : [];

  return {
    data: [...rated, ...filler],
    meta: { days: TRENDING_DAYS, fromRatings: rated.length, filled: filler.length },
  };
}

// "Populares": TMDB mide la popularidad de películas y de series con escalas distintas (las series dan números mucho
// más altos), así que no se pueden ordenar juntas. Sin `type` se intercalan las primeras de cada tipo (película,
// serie, película…); si de un tipo hay menos, sigue el otro.
export async function getPopular(type: TitleType | undefined, limit: number): Promise<HomeSection> {
  if (type) return { data: await findPopularTitles(type, limit) };

  const [movies, series] = await Promise.all([findPopularTitles("movie", limit), findPopularTitles("series", limit)]);
  const mixed = Array.from({ length: Math.max(movies.length, series.length) }, (_, i) => [movies[i], series[i]])
    .flat()
    .filter((title): title is TitleLean => title !== undefined);
  return { data: mixed.slice(0, limit) };
}
