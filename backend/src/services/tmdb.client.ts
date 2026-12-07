// Cliente HTTP de TMDB (API v3) con fetch nativo. Solo backend: el token (TMDB_TOKEN, "API Read Access Token" v4)
// va en el header Authorization: Bearer y NUNCA se loguea ni se devuelve (los errores solo nombran la ruta).
// - Idioma por defecto TMDB_LANGUAGE (es-MX); el service usa TMDB_FALLBACK_LANGUAGE (en-US) de respaldo.
// - Timeout por request, reintento simple ante 429 respetando Retry-After.
// - Como mucho MAX_CONCURRENT requests en paralelo (cola simple), para no pasarse del límite de TMDB.
import {
  TmdbListItem,
  TmdbMovieDetails,
  TmdbPage,
  TmdbSeriesDetails,
} from "../types/tmdb.types.js";

const BASE_URL = "https://api.themoviedb.org/3";
// es-MX y no es-AR: TMDB casi no tiene traducciones es-AR y devuelve las de España ("Resacón en Las Vegas");
// es-MX trae los títulos latinos, que son los que se usan en Argentina ("¿Qué pasó ayer?", "El club de la pelea").
export const TMDB_LANGUAGE = "es-MX";
// Respaldo para la sinopsis vacía y para el match de link:tmdb.
export const TMDB_FALLBACK_LANGUAGE = "en-US";
const TIMEOUT_MS = 10_000;
const MAX_CONCURRENT = 4;
const MAX_RETRIES_429 = 3;

// status: el de TMDB (401, 404, 429, 5xx) o 0 si no hubo respuesta (timeout o red).
export class TmdbError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "TmdbError";
  }
}

// Semáforo: si hay lugar se usa; si no, se espera en la cola. Al liberar, el lugar pasa directo al siguiente.
let active = 0;
const waiting: (() => void)[] = [];

async function acquire(): Promise<void> {
  if (active < MAX_CONCURRENT) {
    active++;
    return;
  }
  await new Promise<void>((resolve) => waiting.push(resolve));
}

function release(): void {
  const next = waiting.shift();
  if (next) next();
  else active--;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// Retry-After viene en segundos (o como fecha HTTP). Si no viene o no se entiende, 1 segundo.
function retryAfterMs(header: string | null): number {
  if (!header) return 1000;
  const seconds = Number(header);
  if (Number.isFinite(seconds)) return Math.max(0, seconds) * 1000;
  const date = Date.parse(header);
  return Number.isNaN(date) ? 1000 : Math.max(0, date - Date.now());
}

type Params = Record<string, string | number | undefined>;

async function tmdbGet<T>(path: string, params: Params = {}): Promise<T> {
  const token = process.env.TMDB_TOKEN;
  if (!token) throw new TmdbError(0, "Falta TMDB_TOKEN en el .env del backend");

  const url = new URL(BASE_URL + path);
  for (const [key, value] of Object.entries({
    ...params,
    language: params.language ?? TMDB_LANGUAGE,
  })) {
    if (value !== undefined) url.searchParams.set(key, String(value));
  }

  await acquire();
  try {
    for (let attempt = 0; ; attempt++) {
      let response: Response;
      try {
        response = await fetch(url, {
          headers: { Authorization: `Bearer ${token}`, accept: "application/json" },
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });
      } catch (error) {
        const reason =
          error instanceof Error && error.name === "TimeoutError"
            ? "no respondió a tiempo"
            : "no se pudo conectar";
        throw new TmdbError(0, `TMDB ${reason} (${path})`);
      }

      if (response.ok) return (await response.json()) as T;

      // Se descarta el cuerpo del error para liberar la conexión.
      await response.body?.cancel();
      if (response.status === 429 && attempt < MAX_RETRIES_429) {
        await sleep(retryAfterMs(response.headers.get("retry-after")));
        continue;
      }
      if (response.status === 401)
        throw new TmdbError(401, "TMDB rechazó el token (revisar TMDB_TOKEN)");
      if (response.status === 404) throw new TmdbError(404, `TMDB no encontró ${path}`);
      throw new TmdbError(response.status, `TMDB respondió ${response.status} en ${path}`);
    }
  } finally {
    release();
  }
}

// Detalle de una película con elenco, equipo, plataformas, clasificación por edad, palabras clave, títulos alternativos
// (DF68) y recomendadas en una sola llamada (DF63: sin pedidos extra).
export function getMovieDetails(tmdbId: number, language?: string): Promise<TmdbMovieDetails> {
  return tmdbGet(`/movie/${tmdbId}`, {
    language,
    append_to_response:
      "credits,watch/providers,release_dates,keywords,alternative_titles,recommendations",
  });
}

// Detalle de una serie: trae las temporadas en el mismo detalle, más plataformas y aggregate_credits
// (el elenco de todas las temporadas; credits solo trae el de la última), más clasificación, palabras clave y recomendadas.
export function getSeriesDetails(tmdbId: number, language?: string): Promise<TmdbSeriesDetails> {
  return tmdbGet(`/tv/${tmdbId}`, {
    language,
    append_to_response:
      "aggregate_credits,watch/providers,content_ratings,keywords,alternative_titles,recommendations",
  });
}

// Solo el texto en otro idioma (para la sinopsis de respaldo en en-US), sin append.
export function getOverview(
  kind: "movie" | "tv",
  tmdbId: number,
  language: string,
): Promise<{ overview?: string | null }> {
  return tmdbGet(`/${kind}/${tmdbId}`, { language });
}

// /movie/popular o /tv/popular: 20 por página, TMDB acepta hasta la página 500.
export function getPopular(kind: "movie" | "tv", page: number): Promise<TmdbPage<TmdbListItem>> {
  return tmdbGet(`/${kind}/popular`, { page });
}

// /trending/{all|movie|tv}/{day|week}: lo que es tendencia hoy o en la semana, 20 por página. En "all" vienen
// también personas.
export function getTrending(
  kind: "all" | "movie" | "tv",
  window: "day" | "week",
  page: number,
): Promise<TmdbPage<TmdbListItem>> {
  return tmdbGet(`/trending/${kind}/${window}`, { page });
}

// /discover/{movie|tv} por popularidad, acotado a lo estrenado entre dos fechas (AAAA-MM-DD): películas por fecha de
// estreno y series por primera emisión. 20 por página.
export function discoverReleases(
  kind: "movie" | "tv",
  from: string,
  to: string,
  page: number,
): Promise<TmdbPage<TmdbListItem>> {
  const dateField = kind === "movie" ? "primary_release_date" : "first_air_date";
  return tmdbGet(`/discover/${kind}`, {
    sort_by: "popularity.desc",
    include_adult: "false",
    [`${dateField}.gte`]: from,
    [`${dateField}.lte`]: to,
    page,
  });
}

// /search/multi (películas, series y personas), /search/movie o /search/tv.
// year filtra por año de estreno (en series, el del primer episodio); language cambia el idioma (default TMDB_LANGUAGE).
export function search(
  kind: "multi" | "movie" | "tv",
  query: string,
  page: number,
  options: { language?: string; year?: number } = {},
): Promise<TmdbPage<TmdbListItem>> {
  const yearParam = kind === "tv" ? "first_air_date_year" : "year";
  return tmdbGet(`/search/${kind}`, {
    query,
    page,
    include_adult: "false",
    language: options.language,
    [yearParam]: kind === "multi" ? undefined : options.year,
  });
}
