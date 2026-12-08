// Capa de servicio de títulos: la lógica de negocio y el acceso a datos, en UN solo lugar.
// No sabe nada de HTTP (req/res). Los ids llegan ya validados (isValidObjectId) por el controller.
// replace/update/delete reciben el documento ya buscado: así el controller puede responder 400/404 antes.
// Baja lógica (DF27): lo público solo ve activos; el admin puede pedir inactivos o todos (?estado, como películas).
import { isValidObjectId, QueryFilter, Types } from "mongoose";
import Title, { ITitle, ITitleDocument } from "../models/Title.js";
import { startOfTomorrowArgentina } from "../lib/argentina-date.js";
import { foldName, withoutLeadingArticle } from "../lib/names.js";
import { accentInsensitiveRegex } from "../lib/escape-regex.js";
import {
  CreateTitleInput,
  ListTitlesInput,
  TITLE_GENRES,
  TitleGenre,
  TitleSort,
  TitleStatus,
  TitleType,
  UpdateTitleInput,
} from "../schemas/title.schema.js";
import { Paginated } from "../types/pagination.types.js";
import { TmdbTitleData } from "./tmdb.mapper.js";
import { deleteRatingsOfTitle } from "./ratings.service.js";
import { removeTitleFromLists } from "./lists.service.js";
import { deleteTitleImagesOf } from "./title-images.service.js";

// Activo = active distinto de false (incluye documentos sin el campo, igual que en películas).
const ACTIVE_ONLY: QueryFilter<ITitleDocument> = { active: { $ne: false } };

function statusFilter(status: TitleStatus): QueryFilter<ITitleDocument> {
  if (status === "inactivas") return { active: false };
  if (status === "todas") return {};
  return { ...ACTIVE_ONLY };
}

// El filtro se arma campo por campo desde input ya validado por Zod: nunca se pasa el input crudo a Mongo.
// `estado` solo cuenta si quien pide puede ver inactivos (admin); si no, siempre "activas".
function buildFilter(
  { search, type, genre, provider, featured, estado, yearFrom, yearTo, sort }: ListTitlesInput,
  canSeeInactive: boolean,
  now: Date = new Date(),
): QueryFilter<ITitleDocument> {
  const filter = statusFilter(canSeeInactive ? (estado ?? "activas") : "activas");
  if (type) filter.type = type;
  if (genre) filter.genres = { $in: genre }; // con varios géneros alcanza con uno
  if (provider) filter["providersAR.name"] = provider; // en un array de subdocumentos, igualdad = "alguno es"
  if (featured !== undefined) filter.featured = featured;
  // Año de estreno (Descubrir y el asistente). Las fechas se guardan en UTC.
  // sort=recientes (DF58): sin estrenos futuros. Hasta el fin del día de hoy en Argentina; los que no tienen fecha
  // tampoco entran, como con cualquier filtro de años. Si también hay yearTo, vale el tope más bajo.
  const upTo = [
    ...(yearTo !== undefined ? [new Date(Date.UTC(yearTo + 1, 0, 1))] : []),
    ...(sort === "recientes" ? [startOfTomorrowArgentina(now)] : []),
  ].sort((a, b) => a.getTime() - b.getTime())[0];
  if (yearFrom !== undefined || upTo) {
    filter.releaseDate = {
      ...(yearFrom !== undefined ? { $gte: new Date(Date.UTC(yearFrom, 0, 1)) } : {}),
      ...(upTo ? { $lt: upTo } : {}),
    };
  }
  if (search) {
    // Regex escapada (no $text): encuentra palabras a medias mientras se escribe ("padri" → "El padrino").
    // Busca en el título traducido, en el original ("prisoners" → "Intriga") y en los alternativos, sin distinguir
    // mayúsculas ni tildes (DF61).
    const safe = accentInsensitiveRegex(search);
    // También en los títulos alternativos (DF68, "seven" → "Se7en"): es un array de textos, el regex vale para cada uno.
    filter.$or = [
      { title: { $regex: safe, $options: "i" } },
      { originalTitle: { $regex: safe, $options: "i" } },
      { alternativeTitles: { $regex: safe, $options: "i" } },
    ];
  }
  return filter;
}

// Los órdenes de Descubrir (?sort=). Los que no tienen el dato (ej.: sin popularidad) quedan al final. "recientes"
// además filtra: solo lo ya estrenado (ver buildFilter).
// _id de desempate en todos: si no, títulos con el mismo valor de orden podrían repetirse entre páginas.
const SORTS: Record<TitleSort, Record<string, 1 | -1>> = {
  popular: { popularity: -1, _id: 1 },
  puntaje: { tmdbRating: -1, _id: 1 },
  recientes: { releaseDate: -1, _id: 1 },
  titulo: { title: 1, _id: 1 },
};

export async function listTitles(
  input: ListTitlesInput,
  canSeeInactive = false,
): Promise<Paginated<ITitleDocument>> {
  const { page, limit, sortBy, sortOrder } = input;
  const sort = input.sort ?? "popular";
  const filter = buildFilter(input, canSeeInactive);

  // Con sortBy manda el orden viejo; si no, ?sort= (por defecto, popular).
  const order: Record<string, 1 | -1> = sortBy
    ? { [sortBy]: sortOrder === "asc" ? 1 : -1, _id: 1 }
    : SORTS[sort];
  const query = Title.find(filter)
    .sort(order)
    .skip((page - 1) * limit)
    .limit(limit);
  // A-Z en castellano: sin mayúsculas ni acentos de por medio ("Ángeles" va con la A).
  if (!sortBy && sort === "titulo") query.collation({ locale: "es", strength: 1 });

  const [data, total] = await Promise.all([query, Title.countDocuments(filter)]);

  return { data, meta: { total, page, limit, totalPages: Math.ceil(total / limit) } };
}

// Lo que se puede elegir en los filtros de Descubrir (GET /api/titulos/filtros): solo títulos activos.
export interface TitleFilterOptions {
  genres: Record<TitleType, { genre: TitleGenre; count: number }[]>;
  years: { min: number | null; max: number | null };
  providers: { provider: string; logoUrl: string | null; count: number }[];
}

export async function getFilterOptions(): Promise<TitleFilterOptions> {
  const [genreRows, yearRows, providerRows] = await Promise.all([
    Title.aggregate<{ _id: { type: TitleType; genre: TitleGenre }; count: number }>([
      { $match: ACTIVE_ONLY },
      { $unwind: "$genres" },
      { $group: { _id: { type: "$type", genre: "$genres" }, count: { $sum: 1 } } },
    ]),
    // $year trabaja en UTC, igual que el filtro de años.
    Title.aggregate<{ min: number; max: number }>([
      { $match: { ...ACTIVE_ONLY, releaseDate: { $type: "date" } } },
      {
        $group: {
          _id: null,
          min: { $min: { $year: "$releaseDate" } },
          max: { $max: { $year: "$releaseDate" } },
        },
      },
    ]),
    Title.aggregate<{ _id: string; logoUrl: string | null; count: number }>([
      { $match: ACTIVE_ONLY },
      { $unwind: "$providersAR" },
      {
        $group: {
          _id: "$providersAR.name",
          logoUrl: { $first: "$providersAR.logoUrl" },
          count: { $sum: 1 },
        },
      },
      { $sort: { count: -1, _id: 1 } },
    ]),
  ]);

  // Los géneros salen en el orden de nuestra lista (el front los ordena por nombre si quiere).
  const byGenre = (type: TitleType) =>
    genreRows
      .filter((row) => row._id.type === type)
      .map((row) => ({ genre: row._id.genre, count: row.count }))
      .sort((a, b) => TITLE_GENRES.indexOf(a.genre) - TITLE_GENRES.indexOf(b.genre));

  return {
    genres: { movie: byGenre("movie"), series: byGenre("series") },
    years: { min: yearRows[0]?.min ?? null, max: yearRows[0]?.max ?? null },
    providers: providerRows.map((row) => ({
      provider: row._id,
      logoUrl: row.logoUrl ?? null,
      count: row.count,
    })),
  };
}

// Sin includeInactive (público y user), un título dado de baja es como si no existiera (el controller responde 404).
export function findTitleById(id: string, includeInactive = false): Promise<ITitleDocument | null> {
  return Title.findOne(includeInactive ? { _id: id } : { _id: id, ...ACTIVE_ONLY });
}

// ---- Lecturas del asistente (F8): solo activos ----

export type TitleLean = ITitle & { _id: Types.ObjectId };

// Los títulos activos de esos ids (los dados de baja o inexistentes no vienen).
export function findActiveTitlesByIds(ids: string[]): Promise<TitleLean[]> {
  return Title.find({ _id: { $in: ids }, ...ACTIVE_ONLY }).lean<TitleLean[]>();
}

// Mínimo de votos para que un puntaje cuente como "de los mejores" (DF63): sin esto, un título con 12 votos y un 9
// le gana a los clásicos. Solo se exige donde el dato existe (los manuales y los que todavía no pasaron por el
// resync no tienen tmdbVotes y no se descartan).
export const MIN_VOTES_FOR_BEST = 500;

// Lo que el asistente puede RECOMENDAR (DF68): ya estrenado (hasta hoy en Argentina, como "recientes" de DF58; sin fecha
// entra) y con al menos MIN_VOTES_TO_RECOMMEND votos, para no ofrecer títulos que nadie conoce. Como en DF63, los que no
// tienen el dato de votos (manuales) no se descartan.
export const MIN_VOTES_TO_RECOMMEND = 300;
function recommendableFilter(
  minVotes: number = MIN_VOTES_TO_RECOMMEND,
  now: Date = new Date(),
): QueryFilter<ITitleDocument> {
  return {
    releaseDate: { $not: { $gte: startOfTomorrowArgentina(now) } },
    $and: [{ $or: [{ tmdbVotes: { $gte: minVotes } }, { tmdbVotes: { $exists: false } }] }],
  };
}

// Título con póster (el Modo deslizar y "¿Qué veo hoy?" muestran tarjetas con imagen) y los campos pesados que esas
// pantallas no usan (DF70).
const HAS_POSTER = { $type: "string", $ne: "" } as const;
const LIGHT_FIELDS = "-cast -providersAR";

// Búsqueda del asistente (DF63): lo de buscar_titulos. Mismo filtro que el listado (texto en título y título original sin
// tildes, género, tipo y años) más la edad máxima (minAge <= N: un título SIN clasificación no entra cuando se pide
// edad) la palabra clave y el director ("qué más hizo"). Ordena por puntaje y, si no se buscó por nombre, exige el mínimo de votos.
export async function searchTitlesForAssistant({
  query,
  genre,
  type,
  yearFrom,
  yearTo,
  maxAge,
  keyword,
  director,
  excludeIds,
  releasedOnly = false,
  limit,
}: {
  query?: string;
  genre?: TitleGenre;
  type?: TitleType;
  yearFrom?: number;
  yearTo?: number;
  maxAge?: number;
  keyword?: string;
  director?: string;
  excludeIds?: string[]; // DF68: lo ya recomendado en la charla
  releasedOnly?: boolean; // DF68: sin estrenos futuros (hasta hoy en Argentina)
  limit: number;
}): Promise<{ total: number; data: TitleLean[] }> {
  const filter = buildFilter(
    { page: 1, limit, search: query, genre: genre && [genre], type, yearFrom, yearTo },
    false,
  );
  if (maxAge !== undefined) filter.minAge = { $lte: maxAge };
  if (keyword) filter.keywords = { $regex: accentInsensitiveRegex(keyword), $options: "i" };
  if (director) filter.directors = { $regex: accentInsensitiveRegex(director), $options: "i" };
  const and: QueryFilter<ITitleDocument>[] = [];
  if (!query)
    and.push({
      $or: [{ tmdbVotes: { $gte: MIN_VOTES_FOR_BEST } }, { tmdbVotes: { $exists: false } }],
    });
  if (releasedOnly) and.push({ releaseDate: { $not: { $gte: startOfTomorrowArgentina() } } });
  if (and.length > 0) filter.$and = and;
  if (excludeIds && excludeIds.length > 0) filter._id = { $nin: excludeIds };

  const [data, total] = await Promise.all([
    Title.find(filter).sort({ tmdbRating: -1, _id: 1 }).limit(limit).lean<TitleLean[]>(),
    Title.countDocuments(filter),
  ]);
  return { total, data };
}

// Títulos activos por nombre o id (DF63, titulos_parecidos): el modelo escribe "Matrix" o "El origen". Un id válido
// se busca por id; un nombre, en el título, en el título original y en los alternativos (DF68: "Seven" → "Se7en",
// "Nightcrawler" → "Primicia mortal"), sin tildes, mayúsculas ni artículo de adelante ("El Zodiaco" → "Zodíaco").
// Entre varios, gana el que coincide exacto (con cualquiera de sus nombres), después el que empieza igual y después el
// que lo contiene; a igualdad, el de más votos. Devuelve el título de cada referencia (o null si no está), en orden.
export async function findTitlesByNames(references: string[]): Promise<(TitleLean | null)[]> {
  const lookup = async (reference: string): Promise<TitleLean | null> => {
    if (isValidObjectId(reference))
      return Title.findOne({ _id: reference, ...ACTIVE_ONLY }).lean<TitleLean>();
    const wanted = foldName(reference);
    if (!wanted) return null;
    const pattern = accentInsensitiveRegex(withoutLeadingArticle(reference));
    const matches = await Title.find({
      ...ACTIVE_ONLY,
      $or: [
        { title: { $regex: pattern, $options: "i" } },
        { originalTitle: { $regex: pattern, $options: "i" } },
        { alternativeTitles: { $regex: pattern, $options: "i" } },
      ],
    })
      .sort({ tmdbVotes: -1, popularity: -1, _id: 1 })
      .limit(30)
      .lean<TitleLean[]>();
    // 0 = exacto, 1 = empieza igual, 2 = lo contiene (en el mejor de sus nombres).
    const rank = (title: TitleLean) =>
      Math.min(
        ...[title.title, title.originalTitle ?? "", ...(title.alternativeTitles ?? [])].map(
          (name) => {
            const candidate = foldName(name);
            return candidate === wanted
              ? 0
              : candidate.startsWith(wanted)
                ? 1
                : candidate.includes(wanted)
                  ? 2
                  : 3;
          },
        ),
      );
    // sort() es estable: a igual rank queda el orden por votos de la consulta.
    return [...matches].sort((a, b) => rank(a) - rank(b))[0] ?? null;
  };
  return Promise.all(references.map(lookup));
}

// Candidatos del asistente que se parecen a unas semillas (DF63): activos, de algún tipo y edad, sin los excluidos, que
// son recomendada (TMDB) de alguna semilla o comparten con alguna un género fuerte (los únicos que habilitan a un
// candidato, ver services/similar.service.ts). El puntaje lo calcula esa misma capa. Los de mejor puntaje de TMDB
// primero, con tope.
// DF70: con `forDeck` (Modo deslizar y "¿Qué veo hoy?") exige póster y no trae el reparto ni dónde verla, que son lo
// más pesado de cada título y esas pantallas no los usan.
export function findSimilarityCandidates({
  tmdbIds,
  strongGenres,
  type,
  maxAge,
  excludeIds,
  limit,
  forDeck = false,
}: {
  tmdbIds: number[];
  strongGenres: TitleGenre[];
  type?: TitleType;
  maxAge?: number;
  excludeIds: string[];
  limit: number;
  forDeck?: boolean;
}): Promise<TitleLean[]> {
  const filter: QueryFilter<ITitleDocument> = {
    ...ACTIVE_ONLY,
    ...recommendableFilter(),
    _id: { $nin: excludeIds },
    $or: [{ tmdbId: { $in: tmdbIds } }, { genres: { $in: strongGenres } }],
  };
  if (type) filter.type = type;
  if (maxAge !== undefined) filter.minAge = { $lte: maxAge };
  if (forDeck) filter.posterUrl = HAS_POSTER;
  const query = Title.find(filter).sort({ tmdbRating: -1, _id: 1 }).limit(limit);
  return (forDeck ? query.select(LIGHT_FIELDS) : query).lean<TitleLean[]>();
}

// Los de mejor puntaje que se pueden ofrecer sin saber nada del usuario (DF70): estrenados, con póster y con al menos
// MIN_VOTES_FOR_BEST votos (si el dato existe), de cualquier época. Es el relleno del Modo deslizar y la base de
// "¿Qué veo hoy?" para quien no tiene historial. El orden por puntaje deja a los clásicos al lado de lo nuevo.
export function findQualityTitles({
  type,
  excludeIds,
  limit,
}: {
  type?: TitleType;
  excludeIds: string[];
  limit: number;
}): Promise<TitleLean[]> {
  const filter: QueryFilter<ITitleDocument> = {
    ...ACTIVE_ONLY,
    ...recommendableFilter(MIN_VOTES_FOR_BEST),
    _id: { $nin: excludeIds },
    posterUrl: HAS_POSTER,
  };
  if (type) filter.type = type;
  return Title.find(filter)
    .sort({ tmdbRating: -1, _id: 1 })
    .limit(limit)
    .select(LIGHT_FIELDS)
    .lean<TitleLean[]>();
}

// Cuántos títulos activos hay y en cuántos aparece cada palabra clave (en minúsculas): sirve para que una palabra clave
// que tienen muchos títulos pese poco (DF63, tipo IDF). Se guarda 10 minutos: el catálogo casi no cambia.
export interface KeywordStats {
  total: number;
  counts: Map<string, number>;
}
const KEYWORD_STATS_TTL_MS = 10 * 60 * 1000;
let keywordStatsCache: { at: number; stats: KeywordStats } | null = null;

export async function getKeywordStats(): Promise<KeywordStats> {
  if (keywordStatsCache && Date.now() - keywordStatsCache.at < KEYWORD_STATS_TTL_MS)
    return keywordStatsCache.stats;
  const [total, rows] = await Promise.all([
    Title.countDocuments(ACTIVE_ONLY),
    Title.aggregate<{ _id: string; n: number }>([
      { $match: ACTIVE_ONLY },
      { $unwind: "$keywords" },
      { $group: { _id: { $toLower: "$keywords" }, n: { $sum: 1 } } },
    ]),
  ]);
  const stats = { total, counts: new Map(rows.map((row) => [row._id, row.n])) };
  keywordStatsCache = { at: Date.now(), stats };
  return stats;
}

// Candidatos del Modo deslizar (DF51): activos, con póster y ya estrenados, por popularidad (los que no la tienen,
// al final) y a igualdad el más nuevo. `since` = estrenados desde esa fecha; sin ella, cualquiera.
export function findDeckTitles({
  type,
  since,
  excludeIds,
  limit,
}: {
  type: TitleType;
  since: Date | null;
  excludeIds: string[];
  limit: number;
}): Promise<TitleLean[]> {
  const filter: QueryFilter<ITitleDocument> = {
    ...ACTIVE_ONLY,
    type,
    _id: { $nin: excludeIds },
    posterUrl: { $type: "string", $ne: "" },
    // $not $gt: deja pasar a los que no tienen fecha (solo cuando no hay `since`).
    releaseDate: since ? { $gte: since, $lte: new Date() } : { $not: { $gt: new Date() } },
  };
  return Title.find(filter)
    .sort({ popularity: -1, releaseDate: -1, _id: 1 })
    .limit(limit)
    .lean<TitleLean[]>();
}

// Candidatos de "¿Qué veo hoy?" (DF54, DF70): activos, con póster, ya estrenados y con votos suficientes (los que se pueden
// recomendar, DF68), del tipo pedido y, si vienen, de esos géneros y con esa condición de duración. Los de mejor
// puntaje primero y, a igualdad, los más populares: el service los ordena por gustos y elige entre ellos con azar.
export function findQuizTitles({
  type,
  genres,
  length,
  excludeIds,
  limit,
}: {
  type: TitleType;
  genres?: TitleGenre[];
  length?: QueryFilter<ITitleDocument>;
  excludeIds: string[];
  limit: number;
}): Promise<TitleLean[]> {
  const filter: QueryFilter<ITitleDocument> = {
    ...length,
    ...ACTIVE_ONLY,
    ...recommendableFilter(),
    type,
    _id: { $nin: excludeIds },
    posterUrl: HAS_POSTER,
  };
  if (genres) filter.genres = { $in: genres };
  return Title.find(filter)
    .sort({ tmdbRating: -1, popularity: -1, _id: 1 })
    .limit(limit)
    .select(LIGHT_FIELDS)
    .lean<TitleLean[]>();
}

// Los mejor puntuados de TMDB, opcionalmente de ciertos géneros o tipo y sin los ids que se excluyan.
// recommendable (DF68): solo lo ya estrenado y con votos suficientes (ver recommendableFilter).
export function findTopTitles({
  genres,
  excludeIds,
  type,
  maxAge,
  recommendable = false,
  limit,
}: {
  genres?: TitleGenre[];
  excludeIds: string[];
  type?: TitleType;
  maxAge?: number; // DF63: minAge <= maxAge (sin clasificación no entra)
  recommendable?: boolean;
  limit: number;
}): Promise<TitleLean[]> {
  const filter: QueryFilter<ITitleDocument> = {
    ...ACTIVE_ONLY,
    ...(recommendable ? recommendableFilter() : {}),
    _id: { $nin: excludeIds },
  };
  if (genres) filter.genres = { $in: genres };
  if (type) filter.type = type;
  if (maxAge !== undefined) filter.minAge = { $lte: maxAge };
  return Title.find(filter).sort({ tmdbRating: -1, _id: 1 }).limit(limit).lean<TitleLean[]>();
}

// "Populares" de la home (F9, DF45): por la popularidad de TMDB que quedó guardada (no se llama a TMDB). Los que
// no la tienen (manuales, o importados antes de F9 y sin resync) quedan al final, ordenados por puntaje.
// Siempre de un solo tipo: las popularidades de películas y series no son comparables.
export function findPopularTitles(type: TitleType, limit: number): Promise<TitleLean[]> {
  return Title.find({ ...ACTIVE_ONLY, type })
    .sort({ popularity: -1, tmdbRating: -1, _id: 1 })
    .limit(limit)
    .lean<TitleLean[]>();
}

// ¿Ya hay otro título con ese (type, tmdbId)? Para responder 400 claro antes de chocar con el índice único.
// exceptId: el título que se está editando (no cuenta como duplicado de sí mismo).
export async function tmdbIdTaken(
  type: TitleType,
  tmdbId: number,
  exceptId?: string,
): Promise<boolean> {
  const filter: QueryFilter<ITitleDocument> = { type, tmdbId };
  if (exceptId) filter._id = { $ne: exceptId };
  return (await Title.exists(filter)) !== null;
}

export function createTitle(input: CreateTitleInput, createdBy: string): Promise<ITitleDocument> {
  return Title.create({ ...input, createdBy });
}

// Plataformas que llegan sin providerId (el formulario del admin reenvía solo nombre y logo, DF74): se les devuelve el
// que ya tenían guardado, por nombre. Así editar un título no hace perder el link de la plataforma hasta el próximo resync.
function keepProviderIds(
  saved: ITitleDocument,
  incoming: CreateTitleInput["providersAR"],
): CreateTitleInput["providersAR"] {
  if (!incoming) return incoming;
  const idByName = new Map(
    saved.providersAR.map((provider) => [provider.name, provider.providerId]),
  );
  return incoming.map((provider) => ({
    ...provider,
    providerId: provider.providerId ?? idByName.get(provider.name),
  }));
}

// PUT: reemplazo completo. Lo opcional que no venga se borra o vuelve a su default.
// No toca active / deletedAt (eso es baja y restaurar), createdBy (quién lo cargó), popularity ni watchLink (datos de TMDB).
export function replaceTitle(
  title: ITitleDocument,
  input: CreateTitleInput,
): Promise<ITitleDocument> {
  title.set({
    originalTitle: undefined,
    overview: undefined,
    releaseDate: undefined,
    runtimeMinutes: undefined,
    genres: [],
    directors: [],
    cast: [],
    posterUrl: undefined,
    backdropUrl: undefined,
    tmdbId: null,
    tmdbRating: undefined,
    tmdbVotes: undefined,
    certification: undefined,
    minAge: null,
    keywords: [],
    similarTmdbIds: [],
    alternativeTitles: [],
    seasons: [],
    originalLanguage: undefined,
    originCountries: [],
    networks: [],
    source: "manual",
    featured: false,
    ...input,
    providersAR: keepProviderIds(title, input.providersAR) ?? [],
  });
  return title.save();
}

// PATCH: solo cambia los campos que vienen en el body (ej.: { featured: true } para destacar).
export function updateTitle(
  title: ITitleDocument,
  input: UpdateTitleInput,
): Promise<ITitleDocument> {
  title.set(
    input.providersAR
      ? { ...input, providersAR: keepProviderIds(title, input.providersAR) }
      : input,
  );
  return title.save();
}

// Póster / backdrop subido a R2 (F7, DF39): guarda la URL pública, o la saca con clearTitleImage.
// No pasa por UpdateTitleInput: ese schema valida URLs que manda el admin, esta la genera el server.
export function setTitleImage(
  title: ITitleDocument,
  field: "posterUrl" | "backdropUrl",
  url: string,
): Promise<ITitleDocument> {
  title.set(field, url);
  return title.save();
}

export function clearTitleImage(
  title: ITitleDocument,
  field: "posterUrl" | "backdropUrl",
): Promise<ITitleDocument> {
  title.set(field, undefined);
  return title.save();
}

// Baja lógica: queda en la base, oculto en lo público y restaurable. Si ya estaba inactivo no cambia nada
// (se conserva la fecha de la primera baja): repetir el DELETE da el mismo resultado.
export async function deactivateTitle(title: ITitleDocument): Promise<ITitleDocument> {
  if (!title.active) return title;
  title.set({ active: false, deletedAt: new Date() });
  return title.save();
}

// Restaurar: vuelve a ser público. Sobre uno activo no hace nada.
export async function restoreTitle(title: ITitleDocument): Promise<ITitleDocument> {
  if (title.active) return title;
  title.set({ active: true, deletedAt: null });
  return title.save();
}

// Baja física: eliminación definitiva, no se puede deshacer. Se lleva sus calificaciones (F4): sin el título
// no se pueden mostrar ni editar, y quedarían sumando en los perfiles. Y se saca de todas las listas (F5). La baja
// LÓGICA no toca ni unas ni otras (ni las imágenes en R2): solo dejan de verse en lo público y vuelven si se restaura
// el título. La baja física también borra sus imágenes de R2 (DF39), sin romper si R2 falla.
export async function deleteTitle(title: ITitleDocument): Promise<void> {
  // Primero el título: si lo demás fallara, lo huérfano ya no sale en ningún listado ni lista.
  await title.deleteOne();
  await Promise.all([
    deleteRatingsOfTitle(title._id),
    removeTitleFromLists(title._id),
    deleteTitleImagesOf(String(title._id)),
  ]);
}

// ---- Títulos de TMDB (F3, DF13/DF14): operación del sistema, no pasa por el CRUD del admin ----

// Busca por (type, tmdbId), activo o no: el que llama decide qué hacer con uno dado de baja.
export function findTitleByTmdbId(type: TitleType, tmdbId: number): Promise<ITitleDocument | null> {
  return Title.findOne({ type, tmdbId });
}

function isDuplicateKeyError(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === 11000;
}

// Upsert por (type, tmdbId): si ya existe le actualiza los datos de TMDB, sin tocar featured, active,
// deletedAt ni createdBy (no vienen en `data`); si no, lo crea con createdBy null (lo trajo el sistema).
// `existing` lo busca antes el que llama (así puede saltear los manuales sin pedirle nada a TMDB).
export async function saveTmdbTitle(
  existing: ITitleDocument | null,
  data: TmdbTitleData,
): Promise<{ title: ITitleDocument; created: boolean }> {
  if (existing) {
    existing.set(data);
    return { title: await existing.save(), created: false };
  }

  try {
    return { title: await Title.create({ ...data, createdBy: null }), created: true };
  } catch (error) {
    // Dos pedidos del mismo título a la vez: el segundo choca con el índice único y usa el que ya quedó.
    if (isDuplicateKeyError(error)) {
      const saved = await findTitleByTmdbId(data.type, data.tmdbId);
      if (saved) return { title: saved, created: false };
    }
    throw error;
  }
}

// Para la búsqueda en TMDB: id local de los resultados que ya están en el catálogo y activos ("type:tmdbId" → _id).
export async function findActiveIdsByTmdb(
  items: { type: TitleType; tmdbId: number }[],
): Promise<Map<string, string>> {
  if (items.length === 0) return new Map();
  const found = await Title.find(
    { ...ACTIVE_ONLY, $or: items.map(({ type, tmdbId }) => ({ type, tmdbId })) },
    { _id: 1, type: 1, tmdbId: 1 },
  ).lean();
  return new Map(found.map((title) => [`${title.type}:${title.tmdbId}`, String(title._id)]));
}
