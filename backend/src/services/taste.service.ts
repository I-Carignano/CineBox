// Perfil de gustos del usuario (DF70): UNA función, sin LLM, que resume lo que hizo en CineBox en semillas positivas y
// negativas con peso. Lo usan el Modo deslizar, "¿Qué veo hoy?" y "Recomendados" (y la herramienta `recomendar` del
// asistente, que pasa por recommendFor). No sabe de HTTP; la puntuación de candidatos está en personalized.service.ts.
// Pesos por título (se suman, con tope MAX_SEED_WEIGHT):
//   - puntaje 4 → 1, 4,5 → 1,5, 5 → 2 (la regla de DF63) ........ lo que más dice: lo vio y cómo le fue
//   - "Me gusta" ................................................. 1,5
//   - "Para ver" (Quiero ver) .................................... 1  (le interesa, pero todavía no sabe si le gusta)
//   - está en alguna de sus listas ............................... 0,75  (lo juntó a propósito)
//   - la vio sin puntuar ......................................... 0,5
//   - escribió una reseña ........................................ 0,5  (se tomó el trabajo de opinar)
// Negativas: puntaje de 2 o menos, con peso 3 − puntaje (2 → 1, 1 → 2, 0,5 → 2,5). Mandan sobre las positivas del mismo
// título (un "Me gusta" con 1 estrella es una semilla negativa) y restan puntaje a lo parecido.
// El puntaje de un título con temporadas calificadas es el promedio de sus puntajes.
// Tope de semillas (las de más peso): 40 positivas y 15 negativas, para que el cálculo siga siendo rápido.
import type { TitleGenre } from "../schemas/title.schema.js";
import { listTitleIdsInListsOf } from "./lists.service.js";
import { listRatingSignals, RatingSignal } from "./ratings.service.js";
import type { Seed } from "./similar.service.js";
import { findActiveTitlesByIds, TitleLean } from "./titles.service.js";

export const HIGH_SCORE = 4;
export const LOW_SCORE = 2;
export const WEIGHTS = { liked: 1.5, watchlist: 1, list: 0.75, watched: 0.5, review: 0.5 };
export const MAX_SEED_WEIGHT = 4;
export const MAX_POSITIVE_SEEDS = 40;
export const MAX_NEGATIVE_SEEDS = 15;

// De dónde viene una semilla (la señal que más pesó), para decirle "porque te gustó X" sin inventar.
export type SeedSource = "rated" | "liked" | "watchlist" | "list" | "watched" | "reviewed";

export interface TasteSeed extends Seed {
  weight: number;
  source: SeedSource;
}

export interface TasteProfile {
  positives: TasteSeed[]; // de más a menos peso
  negatives: TasteSeed[]; // de más a menos peso (el peso es cuánto restar)
  genres: Map<TitleGenre, number>; // cuánto le gusta cada género (suma de los pesos de las positivas)
  seen: string[]; // ids de lo que ya vio: "La vi" o con puntaje (nunca se ofrece como recomendación)
  marked: string[]; // ids de todo lo que tocó: cualquier marca, reseña o lista (el Modo deslizar no lo repite)
}

export const EMPTY_PROFILE: TasteProfile = {
  positives: [],
  negatives: [],
  genres: new Map(),
  seen: [],
  marked: [],
};

// Lo que se sabe de un título del usuario, juntando todas sus calificaciones (el título y cada temporada).
export interface TitleSignals {
  score?: number; // promedio de los puntajes
  watched: boolean;
  liked: boolean;
  watchlist: boolean;
  reviewed: boolean;
  inList: boolean;
}

// Junta las filas de calificaciones (una por título o temporada) y las listas en una entrada por título.
export function collectSignals(
  rows: RatingSignal[],
  listedIds: string[],
): Map<string, TitleSignals> {
  const scores = new Map<string, number[]>();
  const result = new Map<string, TitleSignals>();
  const entry = (id: string): TitleSignals => {
    let found = result.get(id);
    if (!found) {
      found = { watched: false, liked: false, watchlist: false, reviewed: false, inList: false };
      result.set(id, found);
    }
    return found;
  };

  for (const row of rows) {
    const id = String(row.titleId);
    const signals = entry(id);
    if (row.score !== undefined && row.score !== null) {
      scores.set(id, [...(scores.get(id) ?? []), row.score]);
    }
    signals.watched ||= Boolean(row.watched);
    signals.liked ||= Boolean(row.liked);
    signals.watchlist ||= Boolean(row.watchlist);
    signals.reviewed ||= Boolean(row.review?.trim());
  }
  for (const [id, list] of scores) {
    entry(id).score = list.reduce((total, value) => total + value, 0) / list.length;
  }
  for (const id of listedIds) entry(id).inList = true;

  // Una calificación a la que se le sacó todo no cuenta (queda sin ninguna señal).
  for (const [id, signals] of result) {
    const empty =
      signals.score === undefined &&
      !signals.watched &&
      !signals.liked &&
      !signals.watchlist &&
      !signals.reviewed &&
      !signals.inList;
    if (empty) result.delete(id);
  }
  return result;
}

export interface SeedWeight {
  weight: number;
  negative: boolean;
  source: SeedSource;
}

// El peso de un título como semilla (ver la tabla del principio) o null si no dice nada (por ejemplo, un 3).
export function seedWeight(signals: TitleSignals): SeedWeight | null {
  const { score } = signals;
  if (score !== undefined && score <= LOW_SCORE) {
    return { weight: 3 - score, negative: true, source: "rated" };
  }

  const parts: { source: SeedSource; weight: number }[] = [];
  if (score !== undefined && score >= HIGH_SCORE) {
    parts.push({ source: "rated", weight: score - (HIGH_SCORE - 1) });
  }
  if (signals.liked) parts.push({ source: "liked", weight: WEIGHTS.liked });
  if (signals.watchlist) parts.push({ source: "watchlist", weight: WEIGHTS.watchlist });
  if (signals.inList) parts.push({ source: "list", weight: WEIGHTS.list });
  if (signals.watched && score === undefined) {
    parts.push({ source: "watched", weight: WEIGHTS.watched });
  }
  if (signals.reviewed) parts.push({ source: "reviewed", weight: WEIGHTS.review });
  if (parts.length === 0) return null;

  const total = parts.reduce((sum, part) => sum + part.weight, 0);
  const main = parts.reduce((best, part) => (part.weight > best.weight ? part : best));
  return { weight: Math.min(MAX_SEED_WEIGHT, total), negative: false, source: main.source };
}

// Arma el perfil a partir de las señales ya juntadas y los títulos de las semillas. Pura: no toca la base.
export function buildProfile(
  signals: Map<string, TitleSignals>,
  titlesById: Map<string, TitleLean>,
): TasteProfile {
  const positives: TasteSeed[] = [];
  const negatives: TasteSeed[] = [];
  const seen: string[] = [];
  for (const [id, one] of signals) {
    if (one.watched || one.score !== undefined) seen.push(id);
    const found = seedWeight(one);
    const title = titlesById.get(id);
    if (!found || !title) continue;
    (found.negative ? negatives : positives).push({
      title,
      weight: found.weight,
      source: found.source,
    });
  }
  const byWeight = (a: TasteSeed, b: TasteSeed) =>
    b.weight - a.weight || String(a.title._id).localeCompare(String(b.title._id));
  positives.sort(byWeight);
  negatives.sort(byWeight);

  return makeProfile(
    positives.slice(0, MAX_POSITIVE_SEEDS),
    negatives.slice(0, MAX_NEGATIVE_SEEDS),
    seen,
    [...signals.keys()],
  );
}

// Un perfil con las semillas que se le den (lo usan buildProfile y las pruebas con gustos armados a mano).
export function makeProfile(
  positives: TasteSeed[],
  negatives: TasteSeed[] = [],
  seen: string[] = [],
  marked: string[] = [],
): TasteProfile {
  const genres = new Map<TitleGenre, number>();
  for (const { title, weight } of positives) {
    for (const genre of title.genres) genres.set(genre, (genres.get(genre) ?? 0) + weight);
  }
  return { positives, negatives, genres, seen, marked };
}

export async function getTasteProfile(userId: string): Promise<TasteProfile> {
  const [rows, listed] = await Promise.all([
    listRatingSignals(userId),
    listTitleIdsInListsOf(userId),
  ]);
  const signals = collectSignals(rows, listed);

  // Solo se buscan los títulos de las semillas que van a quedar (las de más peso).
  const ranked = [...signals.entries()]
    .flatMap(([id, one]) => {
      const found = seedWeight(one);
      return found ? [{ id, ...found }] : [];
    })
    .sort((a, b) => b.weight - a.weight);
  const ids = [
    ...ranked.filter((item) => !item.negative).slice(0, MAX_POSITIVE_SEEDS),
    ...ranked.filter((item) => item.negative).slice(0, MAX_NEGATIVE_SEEDS),
  ].map((item) => item.id);

  const titles = await findActiveTitlesByIds(ids);
  return buildProfile(signals, new Map(titles.map((title) => [String(title._id), title])));
}

// "Porque te gustó X": en qué semilla se basa un título (la que más se le parece) y cómo decirlo.
export interface Because {
  titleId: string;
  title: string;
  source: SeedSource;
  text: string;
}

const BECAUSE_TEXT: Record<SeedSource, string> = {
  rated: "Porque te gustó",
  liked: "Porque marcaste Me gusta en",
  watchlist: "Porque querés ver",
  list: "Porque tenés en tus listas",
  watched: "Porque viste",
  reviewed: "Porque escribiste una reseña de",
};

export function toBecause(seed: TasteSeed): Because {
  return {
    titleId: String(seed.title._id),
    title: seed.title.title,
    source: seed.source,
    text: `${BECAUSE_TEXT[seed.source]} ${seed.title.title}`,
  };
}
