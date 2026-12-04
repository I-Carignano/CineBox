// Respuestas de /api/inicio (F9, DF45 y DF46). Espejo de backend/src/services/home.service.ts.
import type { Genre, TitleType } from "../lib/titles";
import type { Title } from "./title";

export type TrendingPeriod = "day" | "week"; // "Hoy" / "Esta semana"

// Tarjeta del carrusel grande. Lo que TMDB no tiene viene en null.
export interface HomeCard {
  id: string;
  title: string;
  year: number | null;
  type: TitleType;
  posterUrl: string | null;
  backdropUrl: string | null;
  overview: string | null;
  tmdbRating: number | null;
}

export interface TmdbTrending {
  data: HomeCard[];
  meta: { source: "tmdb" | "featured" };
}

export interface HomeTitles {
  data: Title[];
}

export type HomeRecommended = HomeTitles & { basedOn: { titles: string[]; genres: Genre[] } };

export type HomeTrending = HomeTitles & {
  meta: { days: number; fromRatings: number; filled: number };
};
