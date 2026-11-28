// Mapper TMDB → Title: funciones puras (sin HTTP ni base) que pasan las respuestas de TMDB a nuestros campos.
// Recorta los textos a los máximos del modelo, así un dato largo de TMDB no hace fallar la validación de Mongoose.
import { ITitle } from "../models/Title.js";
import { TitleGenre, TitleType } from "../schemas/title.schema.js";
import {
  TmdbAggregateCastMember,
  TmdbCredits,
  TmdbGenre,
  TmdbListItem,
  TmdbMovieDetails,
  TmdbSeriesDetails,
  TmdbWatchProviders,
} from "../types/tmdb.types.js";

const IMAGE_BASE = "https://image.tmdb.org/t/p";

// Lo que TMDB aporta a un título. featured, active, deletedAt y createdBy NO están: son nuestros y el upsert no los pisa.
export type TmdbTitleData = Omit<ITitle, "featured" | "active" | "deletedAt" | "createdBy" | "tmdbId" | "source"> & {
  tmdbId: number;
  source: "tmdb";
};

// Resultado liviano de la búsqueda (no se guarda). localId lo completa el service si ya está en el catálogo.
export interface TmdbSearchResult {
  type: TitleType;
  tmdbId: number;
  title: string;
  originalTitle: string | null;
  overview: string | null;
  releaseDate: string | null;
  posterUrl: string | null;
  tmdbRating: number | null;
  localId: string | null;
}

// Géneros de TMDB (por id, que no depende del idioma) → nuestra lista. Los que no tienen equivalente
// (Película de TV, Noticias, Talk) se descartan.
const MOVIE_GENRES: Record<number, TitleGenre[]> = {
  28: ["accion"],
  12: ["aventura"],
  16: ["animacion"],
  35: ["comedia"],
  80: ["crimen"],
  99: ["documental"],
  18: ["drama"],
  10751: ["familia"],
  14: ["fantasia"],
  36: ["historia"],
  27: ["terror"],
  10402: ["musica"],
  9648: ["misterio"],
  10749: ["romance"],
  878: ["ciencia_ficcion"],
  53: ["suspenso"],
  10752: ["belico"],
  37: ["western"],
};

const SERIES_GENRES: Record<number, TitleGenre[]> = {
  10759: ["accion", "aventura"], // Action & Adventure
  16: ["animacion"],
  35: ["comedia"],
  80: ["crimen"],
  99: ["documental"],
  18: ["drama"],
  10751: ["familia"],
  10762: ["infantil"], // Kids
  9648: ["misterio"],
  10764: ["reality"],
  10765: ["ciencia_ficcion", "fantasia"], // Sci-Fi & Fantasy
  10766: ["drama"], // Soap (telenovela)
  10768: ["belico"], // War & Politics
  37: ["western"],
};

const unique = <T>(items: T[]): T[] => [...new Set(items)];

// Texto recortado; vacío → undefined.
function text(value: string | null | undefined, max: number): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed.slice(0, max) : undefined;
}

// "AAAA-MM-DD" → Date; vacío o inválido → undefined.
function date(value: string | null | undefined): Date | undefined {
  if (!value) return undefined;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed;
}

export function imageUrl(path: string | null | undefined, size: "w92" | "w500" | "w1280"): string | undefined {
  return path ? `${IMAGE_BASE}/${size}${path}` : undefined;
}

// Puntaje con un decimal; sin votos, TMDB manda 0 y eso no es un puntaje real.
function rating(average: number | undefined, count: number | undefined): number | undefined {
  if (!count || average === undefined) return undefined;
  return Math.min(10, Math.max(0, Math.round(average * 10) / 10));
}

function minutes(value: number | null | undefined): number | undefined {
  return value && value > 0 ? Math.min(1000, Math.round(value)) : undefined;
}

function genres(list: TmdbGenre[] | undefined, table: Record<number, TitleGenre[]>): TitleGenre[] {
  return unique((list ?? []).flatMap((genre) => table[genre.id] ?? [])).slice(0, 10);
}

// Películas: elenco top 10 en el orden de TMDB.
function cast(credits: TmdbCredits | undefined): ITitle["cast"] {
  return [...(credits?.cast ?? [])]
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
    .flatMap((member) => {
      const name = text(member.name, 100);
      return name ? [{ name, character: text(member.character, 150) }] : [];
    })
    .slice(0, 10);
}

// Series: elenco de toda la serie (aggregate_credits), top 10 por cantidad de episodios; el personaje es el
// primero de sus roles. A igual cantidad de episodios, el orden de TMDB.
function seriesCast(members: TmdbAggregateCastMember[] | undefined): ITitle["cast"] {
  return [...(members ?? [])]
    .sort((a, b) => (b.total_episode_count ?? 0) - (a.total_episode_count ?? 0) || (a.order ?? 0) - (b.order ?? 0))
    .flatMap((member) => {
      const name = text(member.name, 100);
      return name ? [{ name, character: text(member.roles?.[0]?.character, 150) }] : [];
    })
    .slice(0, 10);
}

// Dónde verla en Argentina: solo suscripción (flatrate), sin alquiler ni compra.
function providersAR(providers: TmdbWatchProviders | undefined): ITitle["providersAR"] {
  return (providers?.results?.AR?.flatrate ?? [])
    .flatMap((provider) => {
      const name = text(provider.provider_name, 100);
      return name ? [{ name, logoUrl: imageUrl(provider.logo_path, "w92") }] : [];
    })
    .slice(0, 30);
}

function requiredTitle(...candidates: (string | undefined)[]): string {
  for (const candidate of candidates) {
    const value = text(candidate, 200);
    if (value) return value;
  }
  throw new Error("TMDB no trajo un título");
}

// overviewFallback: la sinopsis en el idioma de respaldo (en-US), si en TMDB_LANGUAGE vino vacía.
export function mapMovie(movie: TmdbMovieDetails, overviewFallback?: string | null): TmdbTitleData {
  return {
    type: "movie",
    source: "tmdb",
    tmdbId: movie.id,
    title: requiredTitle(movie.title, movie.original_title),
    originalTitle: text(movie.original_title, 200),
    overview: text(movie.overview, 5000) ?? text(overviewFallback, 5000),
    releaseDate: date(movie.release_date),
    runtimeMinutes: minutes(movie.runtime),
    genres: genres(movie.genres, MOVIE_GENRES),
    directors: unique(
      (movie.credits?.crew ?? []).flatMap((member) => {
        const name = member.job === "Director" ? text(member.name, 100) : undefined;
        return name ? [name] : [];
      })
    ).slice(0, 20),
    cast: cast(movie.credits),
    posterUrl: imageUrl(movie.poster_path, "w500"),
    backdropUrl: imageUrl(movie.backdrop_path, "w1280"),
    tmdbRating: rating(movie.vote_average, movie.vote_count),
    seasons: [],
    providersAR: providersAR(movie["watch/providers"]),
  };
}

export function mapSeries(series: TmdbSeriesDetails, overviewFallback?: string | null): TmdbTitleData {
  const runTimes = (series.episode_run_time ?? []).filter((value) => value > 0);
  return {
    type: "series",
    source: "tmdb",
    tmdbId: series.id,
    title: requiredTitle(series.name, series.original_name),
    originalTitle: text(series.original_name, 200),
    overview: text(series.overview, 5000) ?? text(overviewFallback, 5000),
    releaseDate: date(series.first_air_date),
    // Duración media del episodio (TMDB manda una lista; muchas series la traen vacía).
    runtimeMinutes: minutes(runTimes.length ? runTimes.reduce((sum, value) => sum + value, 0) / runTimes.length : undefined),
    genres: genres(series.genres, SERIES_GENRES),
    // En series no hay "director": van los creadores.
    directors: unique(
      (series.created_by ?? []).flatMap((creator) => {
        const name = text(creator.name, 100);
        return name ? [name] : [];
      })
    ).slice(0, 20),
    cast: seriesCast(series.aggregate_credits?.cast),
    posterUrl: imageUrl(series.poster_path, "w500"),
    backdropUrl: imageUrl(series.backdrop_path, "w1280"),
    tmdbRating: rating(series.vote_average, series.vote_count),
    // Sin la temporada 0 ("Especiales").
    seasons: (series.seasons ?? [])
      .filter((season) => season.season_number > 0)
      .map((season) => ({
        number: season.season_number,
        name: text(season.name, 150),
        episodeCount: season.episode_count ?? undefined,
        airDate: date(season.air_date),
      }))
      .slice(0, 100),
    providersAR: providersAR(series["watch/providers"]),
  };
}

export function mapSearchResult(item: TmdbListItem, type: TitleType): TmdbSearchResult {
  const isMovie = type === "movie";
  return {
    type,
    tmdbId: item.id,
    title: text(isMovie ? item.title : item.name, 200) ?? text(isMovie ? item.original_title : item.original_name, 200) ?? "",
    originalTitle: text(isMovie ? item.original_title : item.original_name, 200) ?? null,
    overview: text(item.overview, 5000) ?? null,
    releaseDate: (isMovie ? item.release_date : item.first_air_date) || null,
    posterUrl: imageUrl(item.poster_path, "w500") ?? null,
    tmdbRating: rating(item.vote_average, item.vote_count) ?? null,
    localId: null,
  };
}
