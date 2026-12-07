// Servicio de TMDB (F3, DF13/DF14): búsqueda, alta bajo demanda e import de populares.
// Junta el cliente HTTP (tmdb.client), el mapper (tmdb.mapper) y el guardado (titles.service). No sabe de HTTP.
// Los títulos "manual" nunca se tocan: si uno ya tiene ese (type, tmdbId), se saltea.
import * as tmdb from "./tmdb.client.js";
import * as titlesService from "./titles.service.js";
import {
  mapMovie,
  mapSearchResult,
  mapSeries,
  TmdbSearchResult,
  TmdbTitleData,
} from "./tmdb.mapper.js";
import { ITitleDocument } from "../models/Title.js";
import { TitleType } from "../schemas/title.schema.js";
import { TmdbListItem } from "../types/tmdb.types.js";

const TMDB_PAGE_SIZE = 20;
const TMDB_MAX_PAGE = 500;
// Títulos procesándose a la vez. Más que el límite del cliente (4 requests) para que, mientras unos se
// guardan en Mongo, otros ya estén pidiendo a TMDB; el cliente igual nunca pasa de 4 en paralelo.
const IMPORT_CONCURRENCY = 8;

// Trae el detalle de TMDB y lo mapea. Si la sinopsis en TMDB_LANGUAGE viene vacía, la pide en TMDB_FALLBACK_LANGUAGE.
export async function fetchTitleData(type: TitleType, tmdbId: number): Promise<TmdbTitleData> {
  if (type === "movie") {
    const movie = await tmdb.getMovieDetails(tmdbId);
    const fallback = movie.overview?.trim()
      ? undefined
      : (await tmdb.getOverview("movie", tmdbId, tmdb.TMDB_FALLBACK_LANGUAGE)).overview;
    return mapMovie(movie, fallback);
  }

  const series = await tmdb.getSeriesDetails(tmdbId);
  const fallback = series.overview?.trim()
    ? undefined
    : (await tmdb.getOverview("tv", tmdbId, tmdb.TMDB_FALLBACK_LANGUAGE)).overview;
  return mapSeries(series, fallback);
}

export type SyncStatus = "created" | "updated" | "skipped";

// Trae un título de TMDB y lo guarda (upsert). `existing` evita volver a buscarlo si el que llama ya lo tiene.
export async function syncTitle(
  type: TitleType,
  tmdbId: number,
  existing?: ITitleDocument | null,
): Promise<{ title: ITitleDocument; status: SyncStatus }> {
  const local =
    existing === undefined ? await titlesService.findTitleByTmdbId(type, tmdbId) : existing;
  if (local?.source === "manual") return { title: local, status: "skipped" };

  const { title, created } = await titlesService.saveTmdbTitle(
    local,
    await fetchTitleData(type, tmdbId),
  );
  return { title, status: created ? "created" : "updated" };
}

// Carga bajo demanda (DF13): el título que ya está en el catálogo con ese (type, tmdbId) o, si no está, se trae de
// TMDB y se guarda. "existing" puede estar dado de baja: qué hacer con eso lo decide el que llama.
// La usan GET /api/titulos/tmdb/:type/:tmdbId y las listas de TMDB del inicio (estrenos y tendencias).
export async function getOrImportTitle(
  type: TitleType,
  tmdbId: number,
): Promise<{ title: ITitleDocument; status: SyncStatus | "existing" }> {
  const existing = await titlesService.findTitleByTmdbId(type, tmdbId);
  if (existing) return { title: existing, status: "existing" };
  return syncTitle(type, tmdbId, null);
}

// El tipo de un resultado de TMDB. Cuando se pidió "all" lo dice media_type; las personas dan null.
export function itemType(item: TmdbListItem, requested: TitleType | "all"): TitleType | null {
  if (requested !== "all") return requested;
  return item.media_type === "movie" ? "movie" : item.media_type === "tv" ? "series" : null;
}

// ---- Vincular títulos manuales (las películas migradas del TP2) con TMDB ----

// "Popularidad alta" = al menos estos votos en TMDB (más estable que el campo popularity, que cambia día a día).
const HIGH_POPULARITY_VOTES = 1000;

export interface TmdbMatch {
  tmdbId: number;
  title: string;
  year: number | null;
  reason: "título" | "popularidad";
  language: string;
}

// Minúsculas, sin tildes ni signos: "¿Qué pasó ayer?" y "Que paso ayer" quedan iguales.
function normalizeTitle(value: string | null | undefined): string {
  return (value ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

const yearOf = (value: string | null | undefined): number | null =>
  value ? Number(value.slice(0, 4)) || null : null;

// Match claro: mismo año ±1 y (título normalizado igual, o el primer resultado con popularidad alta).
function pickMatch(
  results: TmdbListItem[],
  type: TitleType,
  wantedTitles: string[],
  year: number | null,
  language: string,
): TmdbMatch | null {
  const releaseYear = (item: TmdbListItem) =>
    yearOf(type === "movie" ? item.release_date : item.first_air_date);
  const nearYear = (item: TmdbListItem) => {
    const itemYear = releaseYear(item);
    return year === null || (itemYear !== null && Math.abs(itemYear - year) <= 1);
  };
  const toMatch = (item: TmdbListItem, reason: TmdbMatch["reason"]): TmdbMatch => ({
    tmdbId: item.id,
    title: (type === "movie" ? item.title : item.name) ?? "",
    year: releaseYear(item),
    reason,
    language,
  });

  const byTitle = results.find(
    (item) =>
      nearYear(item) &&
      [item.title, item.original_title, item.name, item.original_name].some((candidate) =>
        wantedTitles.includes(normalizeTitle(candidate)),
      ),
  );
  if (byTitle) return toMatch(byTitle, "título");

  const first = results[0];
  if (
    first &&
    year !== null &&
    nearYear(first) &&
    (first.vote_count ?? 0) >= HIGH_POPULARITY_VOTES
  ) {
    return toMatch(first, "popularidad");
  }
  return null;
}

// Busca en TMDB por título y año: primero con el año en TMDB_LANGUAGE y en el de respaldo; si no hay match claro, sin el año
// (así entra el ±1). El texto entre paréntesis se saca de la búsqueda, pero cuenta para comparar
// ("Pecados capitales (Se7en)" busca "Pecados capitales" y acepta "Se7en").
export async function findTmdbMatch(title: ITitleDocument): Promise<TmdbMatch | null> {
  const kind = title.type === "movie" ? "movie" : "tv";
  const year = title.releaseDate ? title.releaseDate.getUTCFullYear() : null;
  const query = title.title.replace(/\s*\([^)]*\)\s*/g, " ").trim() || title.title;
  const inParens = [...title.title.matchAll(/\(([^)]*)\)/g)].map((found) => found[1]);
  const wantedTitles = [title.title, query, title.originalTitle, ...inParens]
    .map((value) => normalizeTitle(value))
    .filter((value) => value.length > 0);

  const attempts: { language: string; year?: number }[] = [
    ...(year !== null
      ? [
          { language: tmdb.TMDB_LANGUAGE, year },
          { language: tmdb.TMDB_FALLBACK_LANGUAGE, year },
        ]
      : []),
    { language: tmdb.TMDB_LANGUAGE },
    { language: tmdb.TMDB_FALLBACK_LANGUAGE },
  ];

  for (const attempt of attempts) {
    const { results } = await tmdb.search(kind, query, 1, attempt);
    const match = pickMatch(results, title.type, wantedTitles, year, attempt.language);
    if (match) return match;
  }
  return null;
}

export type LinkResult = { status: "linked" } | { status: "conflict"; other: ITitleDocument };

// Vincula un título manual con su tmdbId: lo pasa a source "tmdb" y lo completa con el mapper, conservando el
// _id, featured, active, deletedAt y createdBy. Si otro título ya tiene ese (type, tmdbId), no toca nada.
// dryRun: solo revisa el conflicto, sin pedir el detalle ni guardar.
export async function linkManualTitle(
  title: ITitleDocument,
  tmdbId: number,
  dryRun = false,
): Promise<LinkResult> {
  const other = await titlesService.findTitleByTmdbId(title.type, tmdbId);
  if (other && !other._id.equals(title._id)) return { status: "conflict", other };
  if (dryRun) return { status: "linked" };

  await titlesService.saveTmdbTitle(title, await fetchTitleData(title.type, tmdbId));
  return { status: "linked" };
}

// ---- Búsqueda ----

export interface SearchInput {
  q: string;
  type: TitleType | "all";
  page: number;
}

export interface SearchResponse {
  data: TmdbSearchResult[];
  meta: { total: number; page: number; limit: number; totalPages: number };
}

// "all" usa /search/multi y descarta las personas. Cada resultado dice si ya está en el catálogo (localId),
// así el front abre el detalle local en vez de volver a traerlo.
export async function search({ q, type, page }: SearchInput): Promise<SearchResponse> {
  const kind = type === "all" ? "multi" : type === "movie" ? "movie" : "tv";
  const response = await tmdb.search(kind, q, page);

  const results = response.results.flatMap((item) => {
    const found = itemType(item, type);
    return found ? [mapSearchResult(item, found)] : [];
  });

  const localIds = await titlesService.findActiveIdsByTmdb(results);
  return {
    data: results.map((result) => ({
      ...result,
      localId: localIds.get(`${result.type}:${result.tmdbId}`) ?? null,
    })),
    // total y totalPages son los de TMDB (en "all" incluyen las personas que se descartan).
    meta: {
      total: response.total_results,
      page: response.page,
      limit: TMDB_PAGE_SIZE,
      totalPages: Math.min(response.total_pages, TMDB_MAX_PAGE),
    },
  };
}

// ---- Import de populares ----

export interface ImportInput {
  movies: number;
  series: number;
}

export interface ImportSummary {
  requested: { movies: number; series: number };
  found: { movies: number; series: number };
  created: number;
  updated: number;
  skipped: number; // ya estaban como "manual" con ese tmdbId
  failed: number;
  seconds: number;
}

export type ImportProgress = (done: number, total: number, summary: ImportSummary) => void;

// Ids de los `count` más populares, sin repetidos. Entre páginas TMDB a veces repite alguno: si faltan,
// se piden páginas extra (de a una) hasta completar o llegar a la 500.
// Si falla una página se sigue con las demás; si fallan todas las primeras, se corta (ej.: token inválido).
async function popularIds(kind: "movie" | "tv", count: number): Promise<number[]> {
  if (count <= 0) return [];
  const ids = new Set<number>();
  const addPage = (items: { id: number }[]) =>
    items.forEach((item) => ids.size < count && ids.add(item.id));
  const logFailure = (reason: unknown) =>
    console.error(
      `[tmdb] no se pudo leer una página de populares (${kind}): ${reason instanceof Error ? reason.message : String(reason)}`,
    );

  const firstPages = Math.min(TMDB_MAX_PAGE, Math.ceil(count / TMDB_PAGE_SIZE));
  const results = await Promise.allSettled(
    Array.from({ length: firstPages }, (_, index) => tmdb.getPopular(kind, index + 1)),
  );
  const failed = results.filter((result) => result.status === "rejected");
  if (failed.length === results.length) throw failed[0].reason;
  for (const result of results) {
    if (result.status === "fulfilled") addPage(result.value.results);
    else logFailure(result.reason);
  }

  for (let page = firstPages + 1; ids.size < count && page <= TMDB_MAX_PAGE; page++) {
    try {
      const { results: items, total_pages } = await tmdb.getPopular(kind, page);
      addPage(items);
      if (page >= total_pages) break;
    } catch (error) {
      logFailure(error);
    }
  }

  return [...ids];
}

// Corre `worker` sobre todos los items con `limit` a la vez (lo reusa scripts/resincronizar-tmdb.ts).
export async function runPool<T>(
  items: T[],
  limit: number,
  worker: (item: T) => Promise<void>,
): Promise<void> {
  let next = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) await worker(items[next++]);
  });
  await Promise.all(runners);
}

// Importa las películas y series más populares. Un título que falla se cuenta y se loguea, pero no corta el resto.
export async function importPopular(
  { movies, series }: ImportInput,
  onProgress?: ImportProgress,
): Promise<ImportSummary> {
  const startedAt = Date.now();
  const [movieIds, seriesIds] = await Promise.all([
    popularIds("movie", movies),
    popularIds("tv", series),
  ]);
  const jobs: [TitleType, number][] = [
    ...movieIds.map((id): [TitleType, number] => ["movie", id]),
    ...seriesIds.map((id): [TitleType, number] => ["series", id]),
  ];

  const summary: ImportSummary = {
    requested: { movies, series },
    found: { movies: movieIds.length, series: seriesIds.length },
    created: 0,
    updated: 0,
    skipped: 0,
    failed: 0,
    seconds: 0,
  };

  let done = 0;
  await runPool(jobs, IMPORT_CONCURRENCY, async ([type, tmdbId]) => {
    try {
      const { status } = await syncTitle(type, tmdbId);
      summary[status]++;
    } catch (error) {
      summary.failed++;
      const reason = error instanceof Error ? error.message : String(error);
      console.error(`[tmdb] no se pudo importar ${type} ${tmdbId}: ${reason}`);
    }
    done++;
    onProgress?.(done, jobs.length, summary);
  });

  summary.seconds = Math.round((Date.now() - startedAt) / 100) / 10;
  return summary;
}
