// Respuestas de /api/inicio (F9, DF45 a DF47). Espejo de backend/src/services/home.service.ts.
import type { RelaxedFilter } from "../lib/quiz";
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

// GET /api/deslizar (DF51, DF70). personalized: el mazo se armó con el historial del usuario. rangeDays ya no se usa
// (viene siempre null desde DF70): se tipa solo para no romper si el backend lo manda.
export interface SwipeDeck {
  data: HomeCard[];
  meta: { rangeDays: number | null; personalized: boolean };
}

// GET /api/que-veo-hoy (DF54): la tarjeta suma cuánto dura (en series, por episodio) y las temporadas.
export type QuizCard = HomeCard & {
  runtimeMinutes: number | null;
  seasonsCount: number | null; // null en películas
};

// "Porque te gustó X" (DF70): el título del historial al que más se parece la propuesta. text ya viene armado.
export interface Because {
  titleId: string;
  title: string;
  source: "rated" | "liked" | "watchlist" | "list" | "watched" | "reviewed";
  text: string;
}

// because: null sin sesión o sin historial.
export interface QuizPick {
  data: { main: QuizCard | null; alternatives: QuizCard[] };
  meta: {
    exact: number;
    relaxed: RelaxedFilter[];
    basedOn: { genres: Genre[] };
    because: Because | null;
  };
}

export type HomeTrending = HomeTitles & {
  meta: { days: number; fromRatings: number; filled: number };
};
