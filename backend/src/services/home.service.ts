// Secciones de la home (F9, DF45 y DF46). No sabe de HTTP ni consulta Mongo: junta lo que ya saben hacer los services
// de títulos, calificaciones, recomendaciones y tendencias de TMDB. Todas devuelven { data: títulos activos }.
import type { TitleType } from "../schemas/title.schema.js";
import { findTrendingTitles } from "./ratings.service.js";
import { recommendFor, Recommendations } from "./recommendations.service.js";
import { findActiveTitlesByIds, findPopularTitles, findTopTitles, listTitles, TitleLean } from "./titles.service.js";
import { getTmdbTrendingIds, TrendingWindow } from "./tmdb-trending.service.js";

const TRENDING_DAYS = 7;

export interface HomeSection {
  data: TitleLean[];
}

export type HomeRecommended = HomeSection & Pick<Recommendations, "basedOn">;

export type HomeTrending = HomeSection & {
  // De los títulos de data, los primeros `fromRatings` salen de la semana y los últimos `filled` son relleno.
  meta: { days: number; fromRatings: number; filled: number };
};

// ---- Carrusel grande: tendencias de TMDB (DF46) ----

const OVERVIEW_MAX = 200;

export interface HomeCard {
  id: string;
  title: string;
  year: number | null;
  type: TitleType;
  posterUrl: string | null;
  backdropUrl: string | null;
  overview: string | null; // recortada para el carrusel
  tmdbRating: number | null;
}

export interface HomeTmdbTrending {
  data: HomeCard[];
  meta: { source: "tmdb" | "featured" };
}

// Corta en el último espacio antes del máximo, sin signos colgando.
function shortText(text: string | undefined): string | null {
  if (!text) return null;
  if (text.length <= OVERVIEW_MAX) return text;
  const cut = text.slice(0, OVERVIEW_MAX);
  return `${cut.slice(0, cut.lastIndexOf(" ")).replace(/[.,;:]+$/, "")}…`;
}

function toCard(title: Omit<TitleLean, "_id"> & { _id: unknown }): HomeCard {
  return {
    id: String(title._id),
    title: title.title,
    year: title.releaseDate ? title.releaseDate.getUTCFullYear() : null,
    type: title.type,
    posterUrl: title.posterUrl ?? null,
    backdropUrl: title.backdropUrl ?? null,
    overview: shortText(title.overview),
    tmdbRating: title.tmdbRating ?? null,
  };
}

// Si TMDB falla o tarda (o no queda ningún título activo), salen las destacadas que marca el admin: el front recibe
// siempre un 200 con la misma forma y solo cambia meta.source.
export async function getTmdbTrending(
  window: TrendingWindow,
  type: TitleType | "all",
  limit: number
): Promise<HomeTmdbTrending> {
  const ids = await getTmdbTrendingIds(window, type);
  // Mongo no devuelve en el orden de los ids: se reordena. Los dados de baja no vienen.
  const found = new Map((await findActiveTitlesByIds(ids)).map((title) => [String(title._id), title]));
  const trending = ids.flatMap((id) => found.get(id) ?? []);
  if (trending.length > 0) return { data: trending.slice(0, limit).map(toCard), meta: { source: "tmdb" } };

  const featured = await listTitles({
    featured: true,
    type: type === "all" ? undefined : type,
    sortBy: "tmdbRating",
    sortOrder: "desc",
    page: 1,
    limit,
  });
  return { data: featured.data.map((title) => toCard(title.toObject())), meta: { source: "featured" } };
}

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
