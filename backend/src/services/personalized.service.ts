// Ranking personalizado (DF70): puntúa candidatos contra el perfil de gustos (taste.service.ts) con la misma función
// que "títulos parecidos" (similar.service.ts: recomendadas de TMDB, director, palabras clave por rareza y géneros) y
// elige con diversidad y un poco de azar. Lo usan el Modo deslizar, "¿Qué veo hoy?" y "Recomendados". Sin HTTP ni LLM.
//   puntaje neto = lo que suman las semillas positivas − NEGATIVE_FACTOR × lo que suman las negativas
// Un candidato personal tiene que ser "elegible" (recomendada de TMDB de una semilla o género fuerte en común) y llegar a
// MIN_SCORE de puntaje neto. Si no hay suficientes personales se completa con los mejor puntuados de cualquier época.
// El azar es un muestreo ponderado (Efraimidis-Spirakis: cada candidato saca clave = azar^(1/peso) y se ordena por
// clave): los de más peso salen más, pero no siempre los mismos. Sobre ese orden se aplican los topes de diversidad.
import type { TitleType } from "../schemas/title.schema.js";
import {
  findSimilar,
  MIN_SCORE,
  scoreCandidate,
  scoreNet,
  ScoredTitle,
} from "./similar.service.js";
import type { TasteProfile, TasteSeed } from "./taste.service.js";
import type { KeywordStats, TitleLean } from "./titles.service.js";

export const NEGATIVE_FACTOR = 0.5; // cuánto restan las semillas negativas (la mitad de lo que sumarían)
export const PERSONAL_POOL = 600; // candidatos personales que se puntúan por pedido
export const QUALITY_POOL = 300; // relleno de calidad por pedido
export const MAX_DECADE_SHARE = 0.3; // del mazo, como mucho este tanto de una misma década
export const MAX_TYPE_SHARE = 0.65; // sin filtro de tipo, como mucho este tanto de películas o de series

export type Random = () => number;

// ---- Puntaje y peso ----

// Puntaje neto de un candidato contra el perfil (positivas menos negativas) y si es elegible por las positivas.
export function netScore(
  candidate: TitleLean,
  profile: TasteProfile,
  stats?: KeywordStats,
): { net: number; reasons: string[]; eligible: boolean } {
  if (profile.positives.length === 0) return { net: 0, reasons: [], eligible: false };
  const { score, reasons, eligible } = scoreNet(
    candidate,
    profile.positives,
    profile.negatives,
    NEGATIVE_FACTOR,
    stats,
  );
  return { net: score, reasons, eligible };
}

// 0 a 1: de 5 puntos (0) a 9 (1). Sin dato cuenta como 6.
export const qualityOf = (title: TitleLean): number =>
  Math.min(1, Math.max(0, ((title.tmdbRating ?? 6) - 5) / 4));

// Peso del muestreo. Sin nada que ver con sus gustos, solo cuenta la calidad: de 0,2 a 1,2. Si se parece a lo que le gustó,
// parte de 1,5 y suma hasta 3 más según qué tanto (net / (net + 10)): así lo personal gana casi siempre, pero un
// buen título de relleno todavía puede colarse.
export const sampleWeight = (title: TitleLean, net: number): number =>
  net > 0 ? 1.5 + qualityOf(title) ** 2 + 3 * (net / (net + 10)) : 0.2 + qualityOf(title) ** 2;

export interface Candidate {
  title: TitleLean;
  net: number; // 0 si no es personal
  reasons: string[];
  personal: boolean;
  weight: number;
}

export const toCandidate = (
  title: TitleLean,
  profile: TasteProfile,
  stats?: KeywordStats,
): Candidate => {
  const { net, reasons, eligible } = netScore(title, profile, stats);
  // `personal` = pasaría por rankPersonal. Aunque no llegue, lo parecido a lo que le gustó (net > 0) pesa más.
  const affinity = Math.max(0, net);
  return {
    title,
    net: affinity,
    reasons: affinity > 0 ? reasons : [],
    personal: eligible && net >= MIN_SCORE,
    weight: sampleWeight(title, affinity),
  };
};

// Un candidato que ya salió puntuado de rankPersonal.
export const fromScored = ({ title, score, reasons }: ScoredTitle): Candidate => ({
  title,
  net: score,
  reasons,
  personal: true,
  weight: sampleWeight(title, score),
});

// Un candidato de relleno: solo cuenta su calidad.
export const qualityCandidate = (title: TitleLean): Candidate => ({
  title,
  net: 0,
  reasons: [],
  personal: false,
  weight: sampleWeight(title, 0),
});

// ---- Candidatos ----

export interface RankOptions {
  type?: TitleType;
  maxAge?: number;
  excludeIds: string[];
  skip?: (title: TitleLean) => boolean;
  limit?: number; // cuántos puntuados se devuelven (por defecto, todos los de la tanda)
  forDeck?: boolean; // con póster y sin reparto (Modo deslizar)
}

// Los candidatos que se parecen a lo que le gusta, ya con el puntaje neto, de mayor a menor. Sin semillas positivas,
// vacío. Son elegibles y llegan a MIN_SCORE: puede devolver pocos (o ninguno).
export async function rankPersonal(
  profile: TasteProfile,
  { type, maxAge, excludeIds, skip, limit = PERSONAL_POOL, forDeck }: RankOptions,
  stats?: KeywordStats,
): Promise<ScoredTitle[]> {
  if (profile.positives.length === 0) return [];
  const found = await findSimilar({
    seeds: profile.positives,
    negatives: profile.negatives,
    negativeFactor: NEGATIVE_FACTOR,
    type,
    maxAge,
    excludeIds,
    skip,
    limit,
    pool: PERSONAL_POOL,
    forDeck,
    stats,
  });
  return found;
}

// La semilla positiva a la que más se parece un título: para decir "porque te gustó X". Null si ninguna le suma.
export function closestSeed(
  title: TitleLean,
  profile: TasteProfile,
  stats?: KeywordStats,
): TasteSeed | null {
  let best: { seed: TasteSeed; score: number } | null = null;
  for (const seed of profile.positives) {
    const { score } = scoreCandidate(title, [seed], stats);
    if (score > 0 && (!best || score > best.score)) best = { seed, score };
  }
  return best?.seed ?? null;
}

// ---- Elección con diversidad y azar ----

export const decadeOf = (title: TitleLean): number | null =>
  title.releaseDate ? Math.floor(title.releaseDate.getUTCFullYear() / 10) * 10 : null;

export interface PickOptions {
  random?: Random;
  mixTypes?: boolean; // sin filtro de tipo: que no sea todo películas ni todo series
}

// Elige `limit` candidatos: azar ponderado y, sobre ese orden, topes de diversidad (una misma década: MAX_DECADE_SHARE,
// con al menos 2; un mismo tipo: MAX_TYPE_SHARE si se mezclan). Si con los topes no alcanza (poco para elegir), se
// completa con el resto en el mismo orden: es mejor un mazo repetido en década que un mazo corto.
export function pickDiverse(
  candidates: Candidate[],
  limit: number,
  { random = Math.random, mixTypes = false }: PickOptions = {},
): Candidate[] {
  const keyed = candidates
    .map((candidate) => ({ candidate, key: random() ** (1 / candidate.weight) }))
    .sort((a, b) => b.key - a.key)
    .map(({ candidate }) => candidate);

  const decadeCap = Math.max(2, Math.ceil(limit * MAX_DECADE_SHARE));
  const typeCap = Math.ceil(limit * MAX_TYPE_SHARE);
  const byDecade = new Map<number | null, number>();
  const byType = new Map<TitleType, number>();
  const picked: Candidate[] = [];
  const left: Candidate[] = [];

  for (const candidate of keyed) {
    if (picked.length >= limit) break;
    const decade = decadeOf(candidate.title);
    const { type } = candidate.title;
    const decadeFull = (byDecade.get(decade) ?? 0) >= decadeCap;
    const typeFull = mixTypes && (byType.get(type) ?? 0) >= typeCap;
    if (decadeFull || typeFull) {
      left.push(candidate);
      continue;
    }
    byDecade.set(decade, (byDecade.get(decade) ?? 0) + 1);
    byType.set(type, (byType.get(type) ?? 0) + 1);
    picked.push(candidate);
  }
  return [...picked, ...left].slice(0, limit);
}
