// Recomendaciones por contenido (F8, DF43): a partir de lo que el usuario calificó alto, títulos de los mismos
// géneros que todavía no vio ni descartó con "No me interesa" (DF51). Sin HTTP ni LLM: la usa la tool `recomendar` del asistente y se puede reusar en F10.
// Regla: cada título con 4 estrellas o más suma peso a sus géneros (4 → 1, 4,5 → 1,5, 5 → 2). Los candidatos se
// ordenan por la suma de pesos de sus géneros y, a igualdad, por el puntaje de TMDB. Sin nada calificado alto,
// devuelve los mejor puntuados que no vio.
import { TitleGenre, TitleType } from "../schemas/title.schema.js";
import { listRatingSignals } from "./ratings.service.js";
import { findActiveTitlesByIds, findTopTitles, TitleLean } from "./titles.service.js";

const HIGH_SCORE = 4;
const CANDIDATES = 100;

export interface Recommendations {
  basedOn: { titles: string[]; genres: TitleGenre[] }; // vacío = todavía no calificó nada alto
  titles: TitleLean[];
}

export async function recommendFor(userId: string, type: TitleType | undefined, limit: number): Promise<Recommendations> {
  const signals = await listRatingSignals(userId);

  // Fuera: lo visto (marcado "La vi" o con puntaje, en el título o en una temporada) y los "No me interesa".
  const seen = new Set<string>();
  const best = new Map<string, number>(); // título → su mejor puntaje propio
  for (const { titleId, score, watched, dismissed } of signals) {
    const id = String(titleId);
    if (watched || score !== undefined || dismissed) seen.add(id);
    if (score !== undefined && score >= HIGH_SCORE) best.set(id, Math.max(score, best.get(id) ?? 0));
  }

  const liked = await findActiveTitlesByIds([...best.keys()]);
  const weights = new Map<TitleGenre, number>();
  for (const title of liked) {
    const weight = best.get(String(title._id))! - (HIGH_SCORE - 1);
    for (const genre of title.genres) weights.set(genre, (weights.get(genre) ?? 0) + weight);
  }
  const genres = [...weights.entries()].sort((a, b) => b[1] - a[1]).map(([genre]) => genre);

  const candidates = await findTopTitles({
    genres: genres.length > 0 ? genres : undefined,
    excludeIds: [...seen],
    type,
    limit: CANDIDATES,
  });
  const affinity = (title: TitleLean) => title.genres.reduce((total, genre) => total + (weights.get(genre) ?? 0), 0);

  return {
    basedOn: { titles: liked.slice(0, 5).map((title) => title.title), genres: genres.slice(0, 3) },
    // Los candidatos ya vienen por puntaje de TMDB y sort() es estable: a igual afinidad queda ese orden.
    titles: candidates.sort((a, b) => affinity(b) - affinity(a)).slice(0, limit),
  };
}
