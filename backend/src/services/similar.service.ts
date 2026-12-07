// "Títulos parecidos" (F8, DF63): a partir de unos títulos de partida (las semillas), los del catálogo que más se les
// parecen. Sin HTTP ni LLM, y DETERMINISTA: el mismo pedido da siempre el mismo orden, y cada título trae los MOTIVOS
// con datos reales (de qué semillas sale, qué palabras clave y géneros comparte), para que el asistente explique el
// porqué sin inventar. La usan las tools `titulos_parecidos` (semillas = lo que el usuario nombró) y `recomendar`
// (semillas = lo que calificó con 4 estrellas o más) y, por esta última, la sección "Recomendados" del inicio.
// Para que un candidato ENTRE tiene que cumplir una de dos:
//   - estar en las "recomendadas" de TMDB de alguna semilla (mismo tipo), o
//   - compartir con alguna semilla un género FUERTE (todos menos drama, comedia y familia, que son demasiado genéricos).
// Compartir solo palabras clave, o solo un director, no alcanza. Y además el puntaje tiene que llegar a MIN_SCORE: si
// nadie llega, se devuelven menos resultados (o ninguno) en vez de rellenar con cualquier cosa.
// Puntaje de un candidato, por cada semilla (multiplicado por el peso de la semilla, 1 por defecto):
//   - aparece en las "recomendadas" de TMDB de la semilla (mismo tipo) ..... 10  (la señal más fuerte)
//   - mismo director ........................................................ 3
//   - palabras clave en común ............................................... hasta 2 cada una (hasta 5 por semilla):
//       pesan por rareza, 2 * ln(total / títulos que la tienen) / ln(total): una que tienen muchos pesa poco
//   - géneros en común ...................................................... 0,5 cada uno
// Desempate: el puntaje de TMDB y, por último, el id.
import { TitleGenre, TitleType } from "../schemas/title.schema.js";
import {
  findSimilarityCandidates,
  getKeywordStats,
  KeywordStats,
  TitleLean,
} from "./titles.service.js";

export const SIMILAR_WEIGHT = 10;
export const DIRECTOR_WEIGHT = 3;
export const KEYWORD_WEIGHT = 2;
export const GENRE_WEIGHT = 0.5;
export const MIN_SCORE = 4; // por debajo de esto no es "parecido": no se ofrece
// Géneros demasiado genéricos para decir que dos títulos se parecen.
export const WEAK_GENRES: readonly TitleGenre[] = ["drama", "comedia", "familia"];
export const isStrongGenre = (genre: TitleGenre): boolean => !WEAK_GENRES.includes(genre);
// "Más corto / más largo": tiene que ser claramente distinto (hasta el 70 % o desde el 130 % de la referencia).
export const SHORTER_RATIO = 0.7;
export const LONGER_RATIO = 1.3;
const MAX_KEYWORDS_PER_SEED = 5;
const CANDIDATES = 500;

export const isClearlyShorter = (length: number, reference: number): boolean =>
  length <= reference * SHORTER_RATIO;
export const isClearlyLonger = (length: number, reference: number): boolean =>
  length >= reference * LONGER_RATIO;

// Cuánto pesa una palabra clave compartida: KEYWORD_WEIGHT si no hay estadísticas; con ellas, según su rareza (0 si la
// tienen todos los títulos, casi KEYWORD_WEIGHT si la tienen 2).
export function keywordWeight(keyword: string, stats?: KeywordStats): number {
  if (!stats || stats.total <= 1) return KEYWORD_WEIGHT;
  const count = Math.max(1, stats.counts.get(keyword.toLowerCase()) ?? 1);
  return KEYWORD_WEIGHT * Math.max(0, Math.log(stats.total / count) / Math.log(stats.total));
}

export interface Seed {
  title: TitleLean;
  weight?: number; // 1 por defecto
}

export interface ScoredTitle {
  title: TitleLean;
  score: number;
  reasons: string[]; // en castellano, con datos reales
}

const names = (items: string[]): string =>
  items.length <= 1 ? (items[0] ?? "") : `${items.slice(0, -1).join(", ")} y ${items.at(-1)}`;
const genreLabel = (genre: TitleGenre) => genre.replaceAll("_", " ");
const unique = <T>(items: T[]): T[] => [...new Set(items)];
const round1 = (value: number) => Math.round(value * 10) / 10;

// El puntaje de UN candidato contra las semillas, con sus motivos y si cumple la condición para entrar (`eligible`:
// recomendada de alguna semilla o género fuerte en común). Función pura: no toca la base.
export function scoreCandidate(
  candidate: TitleLean,
  seeds: Seed[],
  stats?: KeywordStats,
): { score: number; reasons: string[]; eligible: boolean } {
  let score = 0;
  let eligible = false;
  const similarTo: string[] = [];
  const directorOf: string[] = [];
  const sharedDirectors: string[] = [];
  const sharedKeywords: string[] = [];
  const sharedGenres: TitleGenre[] = [];

  for (const { title: seed, weight = 1 } of seeds) {
    // Los ids de TMDB de películas y de series se pisan entre sí: solo cuenta si son del mismo tipo.
    if (
      candidate.tmdbId !== null &&
      seed.type === candidate.type &&
      seed.similarTmdbIds?.includes(candidate.tmdbId)
    ) {
      score += SIMILAR_WEIGHT * weight;
      similarTo.push(seed.title);
      eligible = true;
    }
    const directors = candidate.directors.filter((director) => seed.directors.includes(director));
    if (directors.length > 0) {
      score += DIRECTOR_WEIGHT * weight;
      directorOf.push(seed.title);
      sharedDirectors.push(...directors);
    }
    const seedKeywords = new Set((seed.keywords ?? []).map((keyword) => keyword.toLowerCase()));
    const keywords = (candidate.keywords ?? []).filter((keyword) =>
      seedKeywords.has(keyword.toLowerCase()),
    );
    // Las más raras primero: son las que valen y las que se muestran.
    const rare = keywords
      .map((keyword) => ({ keyword, weight: keywordWeight(keyword, stats) }))
      .sort((a, b) => b.weight - a.weight);
    score +=
      rare.slice(0, MAX_KEYWORDS_PER_SEED).reduce((total, item) => total + item.weight, 0) * weight;
    sharedKeywords.push(...rare.map((item) => item.keyword));
    const genres = candidate.genres.filter((genre) => seed.genres.includes(genre));
    score += GENRE_WEIGHT * genres.length * weight;
    sharedGenres.push(...genres);
    if (genres.some(isStrongGenre)) eligible = true;
  }

  const reasons: string[] = [];
  if (similarTo.length > 0) reasons.push(`aparece como parecida a ${names(unique(similarTo))}`);
  if (sharedDirectors.length > 0)
    reasons.push(
      `mismo director (${names(unique(sharedDirectors))}) que ${names(unique(directorOf))}`,
    );
  if (sharedKeywords.length > 0)
    reasons.push(`comparte palabras clave: ${unique(sharedKeywords).slice(0, 4).join(", ")}`);
  if (sharedGenres.length > 0)
    reasons.push(`géneros en común: ${unique(sharedGenres).map(genreLabel).join(", ")}`);
  return { score: round1(score), reasons, eligible };
}

// Puntaje neto (DF70): lo que suman las semillas positivas menos `negativeFactor` veces lo que suman las negativas (lo
// que no le gustó). La elegibilidad y los motivos salen solo de las positivas.
export function scoreNet(
  candidate: TitleLean,
  seeds: Seed[],
  negatives: Seed[] = [],
  negativeFactor = 0,
  stats?: KeywordStats,
): { score: number; reasons: string[]; eligible: boolean } {
  const positive = scoreCandidate(candidate, seeds, stats);
  if (negatives.length === 0 || negativeFactor === 0) return positive;
  const negative = scoreCandidate(candidate, negatives, stats).score;
  return { ...positive, score: round1(positive.score - negativeFactor * negative) };
}

// Orden final: más puntaje primero, a igualdad el de mejor puntaje de TMDB y, por último, el id (siempre el mismo orden).
export const byScore = (a: ScoredTitle, b: ScoredTitle): number =>
  b.score - a.score ||
  (b.title.tmdbRating ?? 0) - (a.title.tmdbRating ?? 0) ||
  String(a.title._id).localeCompare(String(b.title._id));

export interface FindSimilarOptions {
  seeds: Seed[];
  type?: TitleType;
  maxAge?: number;
  // Ids que no se ofrecen (ya vistos). Las semillas nunca se ofrecen.
  excludeIds?: string[];
  // Candidatos que se descartan por otra razón (DF68: los que el usuario nombró en la charla).
  skip?: (title: TitleLean) => boolean;
  limit: number;
  // DF70: lo que no le gustó resta puntaje (negativeFactor veces lo que sumaría); `pool` = cuántos candidatos se traen
  // de la base; `forDeck` = con póster y sin reparto; `stats` = las estadísticas de palabras clave si ya se tienen.
  negatives?: Seed[];
  negativeFactor?: number;
  pool?: number;
  forDeck?: boolean;
  stats?: KeywordStats;
}

// Los candidatos que se parecen a las semillas, puntuados: solo los que cumplen la condición para entrar y llegan a
// MIN_SCORE. Puede devolver menos de `limit` (o ninguno): no se rellena.
export async function findSimilar({
  seeds,
  type,
  maxAge,
  excludeIds = [],
  skip,
  limit,
  negatives = [],
  negativeFactor = 0,
  pool = CANDIDATES,
  forDeck = false,
  stats: givenStats,
}: FindSimilarOptions): Promise<ScoredTitle[]> {
  if (seeds.length === 0) return [];
  const [candidates, stats] = await Promise.all([
    findSimilarityCandidates({
      tmdbIds: unique(seeds.flatMap(({ title }) => title.similarTmdbIds ?? [])),
      strongGenres: unique(seeds.flatMap(({ title }) => title.genres)).filter(isStrongGenre),
      type,
      maxAge,
      excludeIds: unique([...excludeIds, ...seeds.map(({ title }) => String(title._id))]),
      limit: pool,
      forDeck,
    }),
    givenStats ?? getKeywordStats(),
  ]);
  return candidates
    .map((title) => ({ title, ...scoreNet(title, seeds, negatives, negativeFactor, stats) }))
    .filter(({ title, eligible, score }) => eligible && score >= MIN_SCORE && !skip?.(title))
    .map(({ title, score, reasons }) => ({ title, score, reasons }))
    .sort(byScore)
    .slice(0, limit);
}
