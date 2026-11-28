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
  provider_name?: string;
  logo_path?: string | null;
}

// append_to_response=watch/providers → { results: { AR: { flatrate: [...] }, US: {...} } }
export interface TmdbWatchProviders {
  results?: Record<string, { flatrate?: TmdbProvider[] } | undefined>;
}

interface TmdbDetailsBase {
  id: number;
  overview?: string | null;
  genres?: TmdbGenre[];
  poster_path?: string | null;
  backdrop_path?: string | null;
  vote_average?: number;
  vote_count?: number;
  credits?: TmdbCredits;
  "watch/providers"?: TmdbWatchProviders;
}

export interface TmdbMovieDetails extends TmdbDetailsBase {
  title?: string;
  original_title?: string;
  release_date?: string | null;
  runtime?: number | null;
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
}

// Ítem de /movie/popular, /tv/popular y /search/*. En /search/multi trae media_type (movie, tv o person).
export interface TmdbListItem {
  id: number;
  media_type?: string;
  title?: string;
  name?: string;
  original_title?: string;
  original_name?: string;
  overview?: string | null;
  release_date?: string | null;
  first_air_date?: string | null;
  poster_path?: string | null;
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
