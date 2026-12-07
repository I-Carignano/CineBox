// Constantes de títulos del lado del front (espejo de backend/src/schemas/title.schema.ts).
export const TITLE_TYPES = ["movie", "series"] as const;
export type TitleType = (typeof TITLE_TYPES)[number];

export const TYPE_LABELS: Record<TitleType, string> = {
  movie: "Película",
  series: "Serie",
};

// Plural, para pestañas y contadores.
export const TYPE_PLURAL_LABELS: Record<TitleType, string> = {
  movie: "Películas",
  series: "Series",
};

export const GENRES = [
  "accion",
  "animacion",
  "aventura",
  "belico",
  "ciencia_ficcion",
  "comedia",
  "crimen",
  "documental",
  "drama",
  "familia",
  "fantasia",
  "historia",
  "infantil",
  "misterio",
  "musica",
  "reality",
  "romance",
  "suspenso",
  "terror",
  "western",
] as const;
export type Genre = (typeof GENRES)[number];

export const GENRE_LABELS: Record<Genre, string> = {
  accion: "Acción",
  animacion: "Animación",
  aventura: "Aventura",
  belico: "Bélico",
  ciencia_ficcion: "Ciencia ficción",
  comedia: "Comedia",
  crimen: "Crimen",
  documental: "Documental",
  drama: "Drama",
  familia: "Familia",
  fantasia: "Fantasía",
  historia: "Historia",
  infantil: "Infantil",
  misterio: "Misterio",
  musica: "Música",
  reality: "Reality",
  romance: "Romance",
  suspenso: "Suspenso",
  terror: "Terror",
  western: "Western",
};

export const SORT_FIELDS = ["createdAt", "title", "releaseDate", "tmdbRating"] as const;
export type SortField = (typeof SORT_FIELDS)[number];
export type SortOrder = "asc" | "desc";

// Opciones del select de orden: cada una combina campo y sentido ("campo:sentido").
export const SORT_OPTIONS: { value: `${SortField}:${SortOrder}`; label: string }[] = [
  { value: "createdAt:desc", label: "Agregados recientemente" },
  { value: "tmdbRating:desc", label: "Mejor puntuados" },
  { value: "releaseDate:desc", label: "Estreno más reciente" },
  { value: "releaseDate:asc", label: "Estreno más antiguo" },
  { value: "title:asc", label: "Título (A-Z)" },
  { value: "title:desc", label: "Título (Z-A)" },
];

// Orden de Descubrir (?sort=, DF56): lo que acepta el backend, con el nombre que se ve.
export const DISCOVER_SORTS = ["popular", "puntaje", "recientes", "titulo"] as const;
export type DiscoverSort = (typeof DISCOVER_SORTS)[number];
export const DISCOVER_SORT_LABELS: Record<DiscoverSort, string> = {
  popular: "Populares",
  puntaje: "Mejor puntaje",
  recientes: "Recientes",
  titulo: "A–Z",
};

// Filtro de baja lógica del listado (?estado=). Solo cuenta para admin; sin él, el backend devuelve activas.
export const TITLE_STATUSES = ["activas", "inactivas", "todas"] as const;
export type TitleStatus = (typeof TITLE_STATUSES)[number];

// Tope de títulos por tipo en POST /api/tmdb/importar (backend: IMPORT_MAX_PER_REQUEST).
export const IMPORT_MAX = 200;

// Logo oficial de TMDB (themoviedb.org/about/logos-attribution) y texto de atribución obligatorio (DF15).
export const TMDB_LOGO_URL =
  "https://www.themoviedb.org/assets/2/v4/logos/v2/blue_short-8e7b30f73a4020692ccca9c88bafe5dcb6f8a62a4c6bc55cd9ba82bb2cd95f6c.svg";
export const TMDB_ATTRIBUTION =
  "This product uses the TMDB API but is not endorsed or certified by TMDB.";
