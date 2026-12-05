// Respuestas de /api/inicio (F9, DF45 a DF47). Espejo de backend/src/services/home.service.ts.
import type { Genre, TitleType } from "../lib/titles";
import type { Title } from "./title";

// Tarjeta de los estrenos, de las tendencias de la semana y del Modo deslizar. Lo que el título no tiene viene en null.
export interface HomeCard {
  id: string;
  title: string;
  year: number | null;
  type: TitleType;
  genre: Genre | null; // el principal
  posterUrl: string | null;
  backdropUrl: string | null;
  overview: string | null;
  tmdbRating: number | null;
}

// source "featured" = respaldo con las destacadas.
export interface HomeCarousel {
  data: HomeCard[];
  meta: { source: "tmdb" | "featured" };
}

export interface HomeTitles {
  data: Title[];
}

export type HomeRecommended = HomeTitles & { basedOn: { titles: string[]; genres: Genre[] } };

// GET /api/deslizar (DF51). rangeDays: el rango más amplio que hizo falta (null = todo el catálogo).
export interface SwipeDeck {
  data: HomeCard[];
  meta: { rangeDays: number | null };
}

export type HomeTrending = HomeTitles & {
  meta: { days: number; fromRatings: number; filled: number };
};
