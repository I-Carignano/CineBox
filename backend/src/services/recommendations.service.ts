// Recomendaciones por contenido (F8, DF43): a partir de lo que el usuario calificó alto, títulos de los mismos
// géneros que todavía no vio. Sin HTTP ni LLM: la usan la tool `recomendar` del asistente y el inicio; "¿Qué veo hoy?"
// (DF54) usa los mismos gustos (getTaste y affinity).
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

export interface Taste {
  seen: string[]; // ids de títulos que ya vio
  liked: TitleLean[]; // los que calificó con 4 estrellas o más
  weights: Map<TitleGenre, number>; // cuánto le gusta cada género
}

export async function getTaste(userId: string): Promise<Taste> {
  const signals = await listRatingSignals(userId);

  // Visto = marcado "La vi" o con puntaje (en el título o en cualquiera de sus temporadas).
  const seen = new Set<string>();
  const best = new Map<string, number>(); // título → su mejor puntaje propio
  for (const { titleId, score, watched } of signals) {
    const id = String(titleId);
    if (watched || score !== undefined) seen.add(id);
    if (score !== undefined && score >= HIGH_SCORE) best.set(id, Math.max(score, best.get(id) ?? 0));
  }

  const liked = await findActiveTitlesByIds([...best.keys()]);
  const weights = new Map<TitleGenre, number>();
  for (const title of liked) {
    const weight = best.get(String(title._id))! - (HIGH_SCORE - 1);
    for (const genre of title.genres) weights.set(genre, (weights.get(genre) ?? 0) + weight);
  }
  return { seen: [...seen], liked, weights };
}

// Cuánto coincide un título con esos gustos: la suma de los pesos de sus géneros.
export const affinity = (title: TitleLean, weights: Taste["weights"]): number =>
  title.genres.reduce((total, genre) => total + (weights.get(genre) ?? 0), 0);

export async function recommendFor(userId: string, type: TitleType | undefined, limit: number): Promise<Recommendations> {
  const { seen, liked, weights } = await getTaste(userId);
  const genres = [...weights.entries()].sort((a, b) => b[1] - a[1]).map(([genre]) => genre);

  const candidates = await findTopTitles({
    genres: genres.length > 0 ? genres : undefined,
    excludeIds: seen,
    type,
    limit: CANDIDATES,
  });

  return {
    basedOn: { titles: liked.slice(0, 5).map((title) => title.title), genres: genres.slice(0, 3) },
    // Los candidatos ya vienen por puntaje de TMDB y sort() es estable: a igual afinidad queda ese orden.
    titles: candidates.sort((a, b) => affinity(b, weights) - affinity(a, weights)).slice(0, limit),
  };
}
