// Constantes y formatos de calificaciones (mismos límites que backend/src/schemas/rating.schema.ts).
export const SCORE_STEP = 0.5;
export const REVIEW_MAX = 2000;

// Claves de la distribución del resumen, de 5 a 0,5 (así se dibujan las barras: la más alta arriba).
export const DISTRIBUTION_KEYS = [
  "5",
  "4.5",
  "4",
  "3.5",
  "3",
  "2.5",
  "2",
  "1.5",
  "1",
  "0.5",
] as const;

// 3.5 -> "3,5"; 4 -> "4"
export const formatScore = (score: number): string =>
  score.toLocaleString("es-AR", { maximumFractionDigits: 2 });

// null = la película o la serie completa.
export const seasonLabel = (season: number | null): string =>
  season === null ? "Serie completa" : `Temporada ${season}`;

// Qué hizo el usuario con un título, para la "Actividad reciente" del perfil: lo más fuerte que tiene su calificación
// (reseña > puntaje > vista > para ver > me gusta). Neutro en género: el título puede ser una película o una serie.
export const activityLabel = (rating: {
  review?: string;
  score?: number;
  watched: boolean;
  watchlist: boolean;
  liked: boolean;
}): string => {
  if (rating.review) return "Reseñó";
  if (rating.score !== undefined) return "Calificó";
  if (rating.watched) return "Marcó como vista";
  if (rating.watchlist) return "Guardó para ver";
  if (rating.liked) return "Le dio me gusta";
  return "Actualizó";
};

// Hoy en AAAA-MM-DD según la hora local (el máximo del input de fecha "la vi el...").
export const todayISO = (): string => {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60_000;
  return new Date(now.getTime() - offset).toISOString().slice(0, 10);
};

// "Ana" / "@ana" / "Usuario eliminado" (DF: el autor borrado queda con todo en null).
export const authorName = (author: { name: string | null; username: string | null }): string =>
  author.name || (author.username ? `@${author.username}` : "Usuario eliminado");

export const isDeletedAuthor = (author: {
  name: string | null;
  username: string | null;
}): boolean => !author.name && !author.username;

// "1 calificación" / "3 calificaciones"
export const plural = (count: number, singular: string, pluralForm: string): string =>
  `${count.toLocaleString("es-AR")} ${count === 1 ? singular : pluralForm}`;

// "3 temporadas · 30 ep." (sin datos de episodios, solo las temporadas).
export const seasonsSummary = (seasons: { episodeCount?: number }[]): string => {
  const episodes = seasons.reduce((total, season) => total + (season.episodeCount ?? 0), 0);
  const label = plural(seasons.length, "temporada", "temporadas");
  return episodes > 0 ? `${label} · ${episodes.toLocaleString("es-AR")} ep.` : label;
};
