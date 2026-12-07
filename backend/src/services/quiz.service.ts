// "¿Qué veo hoy?" (F10, DF54): con las 3 respuestas elige un título principal y hasta 3 alternativas del catálogo. No
// guarda nada y no sabe de HTTP. Es determinístico: las mismas respuestas dan lo mismo; "Dame otra" manda en `exclude`
// lo que ya se mostró.
//   1. Entran los que cumplen las 3 respuestas, sin lo que ya vio (con sesión) ni lo excluido.
//   2. De esos, los 40 más populares, ordenados por afinidad con sus gustos y después por puntaje.
//   3. Si no llegan a 4, se completa aflojando de a un filtro: primero el tiempo y después el ánimo.
import type { QueryFilter } from "mongoose";
import type { ITitleDocument } from "../models/Title.js";
import type { QuizMood, QuizQuery, QuizTime } from "../schemas/quiz.schema.js";
import type { TitleGenre, TitleType } from "../schemas/title.schema.js";
import { HomeCard, toCard } from "./home.service.js";
import { affinity, getTaste, Taste } from "./recommendations.service.js";
import { findQuizTitles, TitleLean } from "./titles.service.js";

const POOL = 40; // de los que cumplen, cuántos de los más populares se ordenan
const RESULTS = 4; // el principal y 3 alternativas

// Qué géneros entran en cada ánimo (alcanza con que el título tenga uno). Las series de TMDB no traen terror, suspenso
// ni romance: por eso cada ánimo agrupa varios.
export const MOOD_GENRES: Record<QuizMood, TitleGenre[]> = {
  reir: ["comedia"],
  emocionarme: ["drama", "romance"],
  accion: ["accion", "aventura", "belico", "western"],
  intriga: ["suspenso", "misterio", "crimen", "terror"],
  otro_mundo: ["ciencia_ficcion", "fantasia"],
};

// "Cuánto tiempo": en películas, los minutos; en series, las temporadas ("seasons.1" existe = tiene al menos 2).
const TIME_FILTERS: Record<TitleType, Record<QuizTime, QueryFilter<ITitleDocument>>> = {
  movie: {
    corto: { runtimeMinutes: { $lte: 105 } },
    normal: { runtimeMinutes: { $gt: 105, $lte: 135 } },
    largo: { runtimeMinutes: { $gt: 135 } },
  },
  series: {
    corto: { "seasons.0": { $exists: true }, "seasons.1": { $exists: false } },
    normal: { "seasons.1": { $exists: true }, "seasons.3": { $exists: false } },
    largo: { "seasons.3": { $exists: true } },
  },
};

export type RelaxedFilter = "time" | "mood";

export type QuizCard = HomeCard & {
  runtimeMinutes: number | null; // series: por episodio
  seasonsCount: number | null; // null en películas
};

export interface QuizPick {
  data: { main: QuizCard | null; alternatives: QuizCard[] };
  meta: {
    exact: number; // cuántos de los devueltos cumplen las 3 respuestas (van primeros)
    relaxed: RelaxedFilter[]; // qué se aflojó para completar
    basedOn: { genres: TitleGenre[] }; // géneros del principal que coinciden con sus gustos
  };
}

const NO_TASTE: Taste = { seen: [], liked: [], weights: new Map(), likedWeights: new Map() };

const toQuizCard = (title: TitleLean): QuizCard => ({
  ...toCard(title),
  runtimeMinutes: title.runtimeMinutes ?? null,
  seasonsCount:
    title.type === "series" ? title.seasons.filter((season) => season.number > 0).length : null,
});

export async function pickTonight(
  userId: string | undefined,
  { type, mood, time, exclude = [] }: QuizQuery,
): Promise<QuizPick> {
  const { seen, weights } = userId ? await getTaste(userId) : NO_TASTE;

  // De más estricto a más flojo. Lo visto y lo excluido no se aflojan nunca.
  const steps: {
    relaxed: RelaxedFilter[];
    genres?: TitleGenre[];
    length?: QueryFilter<ITitleDocument>;
  }[] = [
    { relaxed: [], genres: MOOD_GENRES[mood], length: TIME_FILTERS[type][time] },
    { relaxed: ["time"], genres: MOOD_GENRES[mood] },
    { relaxed: ["time", "mood"] },
  ];

  const picked: TitleLean[] = [];
  let exact = 0;
  let relaxed: RelaxedFilter[] = [];
  for (const step of steps) {
    const found = await findQuizTitles({
      type,
      genres: step.genres,
      length: step.length,
      excludeIds: [...seen, ...exclude, ...picked.map((title) => String(title._id))],
      limit: POOL,
    });
    // sort() es estable: a igual afinidad y puntaje queda el orden por popularidad.
    const best = found
      .sort(
        (a, b) =>
          affinity(b, weights) - affinity(a, weights) || (b.tmdbRating ?? 0) - (a.tmdbRating ?? 0),
      )
      .slice(0, RESULTS - picked.length);
    picked.push(...best);
    if (step.relaxed.length === 0) exact = best.length;
    else if (best.length > 0) relaxed = step.relaxed;
    if (picked.length >= RESULTS) break;
  }

  const [main, ...alternatives] = picked;
  const likedGenres = (main?.genres ?? [])
    .filter((genre) => weights.has(genre))
    .sort((a, b) => weights.get(b)! - weights.get(a)!);

  return {
    data: { main: main ? toQuizCard(main) : null, alternatives: alternatives.map(toQuizCard) },
    meta: { exact, relaxed, basedOn: { genres: likedGenres } },
  };
}
