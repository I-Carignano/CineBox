// Forma (parcial) de las respuestas de la API v3 de TMDB que usamos. Solo los campos que lee el mapper;
// todo opcional o nullable porque TMDB omite o manda vacío lo que no tiene (ej.: release_date "").
export interface TmdbGenre {
  id: number;
  name?: string;
}

export interface TmdbCastMember {
  name?: string;
  character?: string | null;
  order?: number;
  profile_path?: string | null;
}

export interface TmdbCrewMember {
  name?: string;
  job?: string;
}

export interface TmdbCredits {
  cast?: TmdbCastMember[];
  crew?: TmdbCrewMember[];
}

export interface TmdbProvider {
  provider_id?: number;
  provider_name?: string;
  logo_path?: string | null;
}

// append_to_response=watch/providers → { results: { AR: { link, flatrate: [...] }, US: {...} } }. `link` es la página
// "dónde ver" de TMDB para ese país (datos de JustWatch); TMDB no da un link directo por plataforma.
export interface TmdbWatchProviders {
  results?: Record<string, { link?: string; flatrate?: TmdbProvider[] } | undefined>;
}

// append_to_response=release_dates (películas): por país, una lista de estrenos y cada uno con su certification
// (type 3 = estreno en cines). Puede venir vacía ("").
export interface TmdbReleaseDates {
  results?: {
    iso_3166_1?: string;
    release_dates?: { certification?: string | null; type?: number }[];
  }[];
}

// append_to_response=content_ratings (series): un rating por país ("TV-14", "TV-MA"...).
export interface TmdbContentRatings {
  results?: { iso_3166_1?: string; rating?: string | null }[];
}

// append_to_response=keywords: en películas viene como { keywords: [...] } y en series como { results: [...] }.
export interface TmdbKeywords {
  keywords?: { id?: number; name?: string }[];
  results?: { id?: number; name?: string }[];
}

// append_to_response=alternative_titles: en películas viene como { titles: [...] } y en series como { results: [...] }.
export interface TmdbAlternativeTitles {
  titles?: { iso_3166_1?: string; title?: string }[];
  results?: { iso_3166_1?: string; title?: string }[];
}

// append_to_response=recommendations: la primera página (20) de /recommendations, del mismo tipo que el título.
export interface TmdbRecommendations {
  results?: { id: number }[];
}

interface TmdbDetailsBase {
  id: number;
  overview?: string | null;
  genres?: TmdbGenre[];
  poster_path?: string | null;
  backdrop_path?: string | null;
  vote_average?: number;
  vote_count?: number;
  popularity?: number;
  credits?: TmdbCredits;
  "watch/providers"?: TmdbWatchProviders;
  keywords?: TmdbKeywords;
  alternative_titles?: TmdbAlternativeTitles;
  recommendations?: TmdbRecommendations;
  original_language?: string | null; // ISO 639-1, ej.: "en"
  origin_country?: string[]; // ISO 3166-1, ej.: ["US"] (en películas viene desde 2024; si no, production_countries)
}

export interface TmdbMovieDetails extends TmdbDetailsBase {
  title?: string;
  original_title?: string;
  release_date?: string | null;
  runtime?: number | null;
  production_countries?: { iso_3166_1?: string; name?: string }[];
  release_dates?: TmdbReleaseDates;
}

export interface TmdbSeason {
  season_number: number;
  name?: string | null;
  episode_count?: number | null;
  air_date?: string | null;
}

// aggregate_credits de una serie: el elenco de TODAS las temporadas, con los personajes y episodios de cada uno.
export interface TmdbAggregateCastMember {
  name?: string;
  total_episode_count?: number;
  order?: number;
  profile_path?: string | null;
  roles?: { character?: string | null; episode_count?: number }[];
}

export interface TmdbSeriesDetails extends TmdbDetailsBase {
  name?: string;
  original_name?: string;
  first_air_date?: string | null;
  episode_run_time?: number[];
  created_by?: { name?: string }[];
  seasons?: TmdbSeason[];
  aggregate_credits?: { cast?: TmdbAggregateCastMember[] };
  networks?: { name?: string }[];
  content_ratings?: TmdbContentRatings;
  // Último episodio emitido y el próximo: de acá sale la duración si episode_run_time viene vacío.
  last_episode_to_air?: { runtime?: number | null } | null;
  next_episode_to_air?: { runtime?: number | null } | null;
}

// Ítem de /movie/popular, /tv/popular, /search/*, /trending/* y /discover/*. En /search/multi y /trending/all trae media_type
// (movie, tv o person).
export interface TmdbListItem {
  id: number;
  media_type?: string;
  adult?: boolean;
  title?: string;
  name?: string;
  original_title?: string;
  original_name?: string;
  overview?: string | null;
  release_date?: string | null;
  first_air_date?: string | null;
  poster_path?: string | null;
  backdrop_path?: string | null;
  vote_average?: number;
  vote_count?: number;
  popularity?: number;
}

export interface TmdbPage<T> {
  page: number;
  results: T[];
  total_pages: number;
  total_results: number;
}
