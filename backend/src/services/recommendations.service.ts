// Recomendaciones por contenido (F8, DF43, DF63): a partir de lo que el usuario calificó alto, los títulos que más se
// parecen y que todavía no vio. Sin HTTP ni LLM: la usan la tool `recomendar` del asistente y el inicio; "¿Qué veo
// hoy?" (DF54) usa los mismos gustos (getTaste y affinity).
// Regla (DF63): cada título con 4 estrellas o más es una SEMILLA con peso (4 → 1, 4,5 → 1,5, 5 → 2) y los candidatos
// se puntúan con la misma función que `titulos_parecidos` (services/similar.service.ts: recomendadas de TMDB, director,
// palabras clave y géneros en común), cada uno con sus motivos. Sin nada calificado alto, o si ningún candidato se
// parece a nada, devuelve los mejor puntuados que no vio.
import { TitleGenre, TitleType } from "../schemas/title.schema.js";
import { listRatingSignals } from "./ratings.service.js";
import { findSimilar } from "./similar.service.js";
import { findActiveTitlesByIds, findTopTitles, TitleLean } from "./titles.service.js";

const HIGH_SCORE = 4;

export interface Recommendations {
  basedOn: { titles: string[]; genres: TitleGenre[] }; // vacío = todavía no calificó nada alto
  titles: TitleLean[];
  // Por qué se recomienda cada uno (id → motivos con datos reales). Vacío si no hubo semillas.
  reasons: Map<string, string[]>;
}

export interface Taste {
  seen: string[]; // ids de títulos que ya vio
  liked: TitleLean[]; // los que calificó con 4 estrellas o más
  weights: Map<TitleGenre, number>; // cuánto le gusta cada género
  likedWeights: Map<string, number>; // id del título que le gustó → su peso como semilla (4 → 1, 4,5 → 1,5, 5 → 2)
}

export async function getTaste(userId: string): Promise<Taste> {
  const signals = await listRatingSignals(userId);

  // Visto = marcado "La vi" o con puntaje (en el título o en cualquiera de sus temporadas).
  const seen = new Set<string>();
  const best = new Map<string, number>(); // título → su mejor puntaje propio
  for (const { titleId, score, watched } of signals) {
    const id = String(titleId);
    if (watched || score !== undefined) seen.add(id);
    if (score !== undefined && score >= HIGH_SCORE)
      best.set(id, Math.max(score, best.get(id) ?? 0));
  }

  const liked = await findActiveTitlesByIds([...best.keys()]);
  const weights = new Map<TitleGenre, number>();
  const likedWeights = new Map<string, number>();
  for (const title of liked) {
    const weight = best.get(String(title._id))! - (HIGH_SCORE - 1);
    likedWeights.set(String(title._id), weight);
    for (const genre of title.genres) weights.set(genre, (weights.get(genre) ?? 0) + weight);
  }
  return { seen: [...seen], liked, weights, likedWeights };
}

// Cuánto coincide un título con esos gustos: la suma de los pesos de sus géneros.
export const affinity = (title: TitleLean, weights: Taste["weights"]): number =>
  title.genres.reduce((total, genre) => total + (weights.get(genre) ?? 0), 0);

export async function recommendFor(
  userId: string,
  type: TitleType | undefined,
  limit: number,
  maxAge?: number,
  alsoExclude: string[] = [], // ya recomendados en la charla (DF68)
  skip?: (title: TitleLean) => boolean, // los que el usuario nombró en la charla (DF68)
): Promise<Recommendations> {
  const { seen: seenIds, liked, weights, likedWeights } = await getTaste(userId);
  const seen = [...seenIds, ...alsoExclude];
  const genres = [...weights.entries()].sort((a, b) => b[1] - a[1]).map(([genre]) => genre);
  const basedOn = {
    titles: liked.slice(0, 5).map((title) => title.title),
    genres: genres.slice(0, 3),
  };

  // Con semillas: los que más se parecen a lo que le gustó (sin lo ya visto).
  const similar = await findSimilar({
    seeds: liked.map((title) => ({ title, weight: likedWeights.get(String(title._id)) })),
    type,
    maxAge,
    excludeIds: seen,
    skip,
    limit,
  });
  if (similar.length > 0) {
    return {
      basedOn,
      titles: similar.map(({ title }) => title),
      reasons: new Map(similar.map(({ title, reasons }) => [String(title._id), reasons])),
    };
  }

  // Sin semillas (o sin nada parecido): los mejor puntuados que no vio.
  // Con el filtro de recomendables (DF68): estrenados y con votos. Se piden de más porque `skip` puede descartar.
  const top = await findTopTitles({
    excludeIds: seen,
    type,
    maxAge,
    recommendable: true,
    limit: skip ? limit + 10 : limit,
  });
  return {
    basedOn,
    titles: top.filter((title) => !skip?.(title)).slice(0, limit),
    reasons: new Map(),
  };
}
