// Misma forma que ITitle en el backend (backend/src/models/Title.ts). El JSON no trae tipos: los declaramos a mano.
import type {
  DiscoverSort,
  Genre,
  SortField,
  SortOrder,
  TitleStatus,
  TitleType,
} from "../lib/titles";

export interface CastMember {
  name: string;
  character?: string;
  profileUrl?: string | null; // foto de TMDB (w185); null si no tiene
}

export interface Season {
  number: number;
  name?: string;
  episodeCount?: number;
  airDate?: string; // ISO completo
}

export interface Provider {
  name: string;
  logoUrl?: string;
  providerId?: number; // id de la plataforma (DF74); los títulos sin resincronizar y los manuales pueden no traerlo
  homepage?: string | null; // home de la plataforma en Argentina (DF74, solo lectura): respaldo cuando no hay watchLink
}

// Lo que se manda de una plataforma en POST y PUT: sin `homepage` (el servidor la calcula y no la acepta).
export type ProviderInput = Pick<Provider, "name" | "logoUrl" | "providerId">;

export interface Title {
  _id: string;
  type: TitleType;
  title: string;
  originalTitle?: string;
  overview?: string;
  releaseDate?: string; // ISO completo: "1999-03-31T00:00:00.000Z" (series: primer episodio)
  runtimeMinutes?: number; // series: duración media del episodio
  genres: Genre[];
  directors: string[]; // series: creadores
  cast: CastMember[];
  posterUrl?: string;
  backdropUrl?: string;
  tmdbId: number | null; // null en las altas manuales
  tmdbRating?: number; // 0–10
  seasons: Season[];
  providersAR: Provider[];
  // Página "dónde ver" para Argentina (DF74): un https con locale=AR, o null si no hay datos. Opcional: los títulos
  // anteriores a DF74 y los manuales no lo traen.
  watchLink?: string | null;
  // Opcionales: los títulos guardados antes de estos campos (o los manuales) pueden no traerlos.
  originalLanguage?: string; // ISO 639-1, ej.: "en"
  originCountries?: string[]; // en español, ej.: ["Estados Unidos"]
  networks?: string[]; // series: cadenas (ej.: ["HBO"]); películas: vacío
  source: "tmdb" | "manual";
  featured: boolean;
  // Baja lógica (DF27): active=false + fecha. Lo público nunca ve inactivos; el admin sí.
  active: boolean;
  deletedAt: string | null;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
}

// Imagen de un título que sube el admin (F7, DF39): el póster (2:3) o el fondo (16:9).
export type TitleImageKind = "poster" | "backdrop";

// Body de POST y PUT /api/titulos (sin active, deletedAt ni createdBy: los maneja el servidor).
export interface TitlePayload {
  type: TitleType;
  title: string;
  originalTitle?: string;
  overview?: string;
  releaseDate?: string; // AAAA-MM-DD
  runtimeMinutes?: number;
  genres: Genre[];
  directors: string[];
  cast: CastMember[];
  posterUrl?: string;
  backdropUrl?: string;
  tmdbId?: number | null;
  tmdbRating?: number;
  seasons: { number: number; name?: string; episodeCount?: number; airDate?: string }[];
  providersAR: ProviderInput[];
  originalLanguage?: string;
  originCountries?: string[];
  networks?: string[];
  source?: "tmdb" | "manual";
  featured: boolean;
}

// Envelope de los listados paginados del backend: { data, meta }.
export interface Paginated<T> {
  data: T[];
  meta: { total: number; page: number; limit: number; totalPages: number };
}

// Query params de GET /api/titulos (SPEC §4).
export interface TitleFilters {
  page: number;
  limit: number;
  search?: string;
  type?: TitleType;
  genre?: Genre;
  featured?: boolean;
  sortBy: SortField;
  sortOrder: SortOrder;
  estado?: TitleStatus;
}

// Descubrir (DF56, DF57): filtros que viven en la URL y query params de GET /api/titulos para ese listado.
export interface DiscoverFilters {
  type?: TitleType;
  genre: Genre[];
  yearFrom?: number;
  yearTo?: number;
  provider?: string;
  sort: DiscoverSort;
  page: number;
}

export interface DiscoverQuery {
  // Texto del selector de títulos (DF62): busca en el título y en el original, sin distinguir tildes (DF61).
  search?: string;
  type?: TitleType;
  genre?: string; // varios, separados por coma
  yearFrom?: number;
  yearTo?: number;
  provider?: string;
  sort: DiscoverSort;
  page: number;
  limit: number;
}

// GET /api/titulos/filtros: lo que hay para elegir en Descubrir (solo títulos activos).
export interface TitleFilterOptions {
  genres: Record<TitleType, { genre: Genre; count: number }[]>;
  years: { min: number | null; max: number | null };
  providers: { provider: string; logoUrl: string | null; count: number }[];
}

// Resultado de GET /api/tmdb/buscar: localId es el _id si ya está en el catálogo (y activo).
export interface TmdbSearchResult {
  type: TitleType;
  tmdbId: number;
  title: string;
  originalTitle: string | null;
  overview: string | null;
  releaseDate: string | null; // "AAAA-MM-DD"
  posterUrl: string | null;
  tmdbRating: number | null;
  localId: string | null;
}

export interface TmdbSearchParams {
  q: string;
  type: TitleType | "all";
  page: number;
}

// Respuesta de POST /api/tmdb/importar.
export interface ImportSummary {
  requested: { movies: number; series: number };
  found: { movies: number; series: number };
  created: number;
  updated: number;
  skipped: number;
  failed: number;
  seconds: number;
}
