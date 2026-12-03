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

export function imageUrl(
  path: string | null | undefined,
  size: "w92" | "w185" | "w500" | "w1280"
): string | undefined {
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

// Foto del actor (w185, la que usa TMDB en sus listas de reparto); null si no tiene.
const profileUrl = (path: string | null | undefined): string | null => imageUrl(path, "w185") ?? null;

// Películas: elenco top 10 en el orden de TMDB.
function cast(credits: TmdbCredits | undefined): ITitle["cast"] {
  return [...(credits?.cast ?? [])]
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
    .flatMap((member) => {
      const name = text(member.name, 100);
      return name
        ? [{ name, character: text(member.character, 150), profileUrl: profileUrl(member.profile_path) }]
        : [];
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
      return name
        ? [{ name, character: text(member.roles?.[0]?.character, 150), profileUrl: profileUrl(member.profile_path) }]
        : [];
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

// Nombres de país en español a partir del código ISO 3166-1 ("US" → "Estados Unidos"), con el ICU de Node.
// Un código que no conoce lo devuelve igual (ej.: "XX"): ese se descarta.
const countryNames = new Intl.DisplayNames(["es"], { type: "region" });

function countries(codes: (string | undefined)[]): string[] {
  return unique(
    codes.flatMap((code) => {
      const iso = code?.trim().toUpperCase();
      if (!iso || !/^[A-Z]{2}$/.test(iso)) return [];
      try {
        const name = countryNames.of(iso);
        return name && name !== iso ? [name.slice(0, 100)] : [];
      } catch {
        return [];
      }
    })
  ).slice(0, 20);
}

// "en", "es"… (ISO 639-1). TMDB usa "xx" para "sin idioma": eso no es un idioma.
function language(value: string | null | undefined): string | undefined {
  const code = value?.trim().toLowerCase();
  return code && /^[a-z]{2,3}$/.test(code) && code !== "xx" ? code : undefined;
}

// Duración de una serie: el promedio de episode_run_time; si viene vacío (pasa en muchas series), la del
// último episodio emitido o, si no hay, la del próximo. Sin ninguna, undefined (el campo no se guarda).
function seriesRuntime(series: TmdbSeriesDetails): number | undefined {
  const runTimes = (series.episode_run_time ?? []).filter((value) => value > 0);
  if (runTimes.length) return minutes(runTimes.reduce((sum, value) => sum + value, 0) / runTimes.length);
  return minutes(series.last_episode_to_air?.runtime) ?? minutes(series.next_episode_to_air?.runtime);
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
    popularity: movie.popularity,
    seasons: [],
    providersAR: providersAR(movie["watch/providers"]),
    originalLanguage: language(movie.original_language),
    // origin_country (códigos) y, en las que no lo traen, production_countries.
    originCountries: countries(
      movie.origin_country?.length
        ? movie.origin_country
        : (movie.production_countries ?? []).map((country) => country.iso_3166_1)
    ),
    networks: [],
  };
}

export function mapSeries(series: TmdbSeriesDetails, overviewFallback?: string | null): TmdbTitleData {
  return {
    type: "series",
    source: "tmdb",
    tmdbId: series.id,
    title: requiredTitle(series.name, series.original_name),
    originalTitle: text(series.original_name, 200),
    overview: text(series.overview, 5000) ?? text(overviewFallback, 5000),
    releaseDate: date(series.first_air_date),
    // Duración media del episodio (ver seriesRuntime).
    runtimeMinutes: seriesRuntime(series),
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
    popularity: series.popularity,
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
    originalLanguage: language(series.original_language),
    originCountries: countries(series.origin_country ?? []),
    networks: unique(
      (series.networks ?? []).flatMap((network) => {
        const name = text(network.name, 100);
        return name ? [name] : [];
      })
    ).slice(0, 20),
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
