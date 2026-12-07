// ¿Qué veo hoy? (F10, DF55), sin React: las 3 preguntas, cómo se leen de la URL y lo ya mostrado en la búsqueda.
// Los valores son los de GET /api/que-veo-hoy (backend/src/schemas/quiz.schema.ts).
import { EXCLUDE_MAX } from "./swipe";
import type { TitleType } from "./titles";

export type QuizMood = "reir" | "emocionarme" | "accion" | "intriga" | "otro_mundo";
export type QuizTime = "corto" | "normal" | "largo";
export type RelaxedFilter = "time" | "mood";

export interface QuizAnswers {
  type: TitleType;
  mood: QuizMood;
  time: QuizTime;
}

export interface QuizOption {
  value: string;
  label: string;
  hint: string;
  emoji: string;
  // Cómo se lee en el resumen del resultado, si el label solo no alcanza
  summary?: string;
}

export interface QuizStep {
  param: keyof QuizAnswers;
  question: string;
  options: QuizOption[];
}

const TYPE_OPTIONS: QuizOption[] = [
  { value: "movie", label: "Película", hint: "Una historia que empieza y termina", emoji: "🎬" },
  { value: "series", label: "Serie", hint: "Para seguir por temporadas", emoji: "📺" },
];

const MOOD_OPTIONS: QuizOption[] = [
  { value: "reir", label: "Reírme", hint: "Comedias", emoji: "😂" },
  { value: "emocionarme", label: "Emocionarme", hint: "Drama y romance", emoji: "😢" },
  { value: "accion", label: "Acción", hint: "Acción, aventura, bélico y western", emoji: "💥" },
  { value: "intriga", label: "Intriga", hint: "Suspenso, misterio, crimen y terror", emoji: "🔍" },
  { value: "otro_mundo", label: "Otro mundo", hint: "Ciencia ficción y fantasía", emoji: "🚀" },
];

// "Cuánto tiempo" quiere decir otra cosa según el tipo: minutos en películas, temporadas en series.
const timeOptions = (hints: [string, string, string]): QuizOption[] => [
  { value: "corto", label: "Poco", summary: "Poco tiempo", hint: hints[0], emoji: "⚡" },
  { value: "normal", label: "Normal", summary: "Tiempo normal", hint: hints[1], emoji: "🕒" },
  { value: "largo", label: "Mucho", summary: "Mucho tiempo", hint: hints[2], emoji: "🍿" },
];

const TIME_OPTIONS: Record<TitleType, QuizOption[]> = {
  movie: timeOptions(["Hasta 1 h 45 min", "Entre 1 h 46 min y 2 h 15 min", "Más de 2 h 15 min"]),
  series: timeOptions(["1 temporada", "2 o 3 temporadas", "4 temporadas o más"]),
};

export const quizSteps = (type: string | undefined): QuizStep[] => [
  { param: "type", question: "¿Película o serie?", options: TYPE_OPTIONS },
  { param: "mood", question: "¿Qué ganas tenés?", options: MOOD_OPTIONS },
  {
    param: "time",
    question: "¿Cuánto tiempo tenés?",
    options: TIME_OPTIONS[type === "series" ? "series" : "movie"],
  },
];

export const QUIZ_LENGTH = 3;

// Las respuestas válidas de la URL, en orden: se corta en la primera que falte o no exista. Cuántas hay dice en qué
// pregunta se está; con las 3, toca el resultado.
export const readAnswers = (params: URLSearchParams): QuizOption[] => {
  const chosen: QuizOption[] = [];
  for (const step of quizSteps(params.get("type") ?? undefined)) {
    const option = step.options.find((item) => item.value === params.get(step.param));
    if (!option) break;
    chosen.push(option);
  }
  return chosen;
};

// El query string con esas respuestas, en el orden de las preguntas.
export const answerParams = (values: string[]): URLSearchParams => {
  const steps = quizSteps(values[0]);
  return new URLSearchParams(values.map((value, index) => [steps[index].param, value]));
};

// Lo ya mostrado en esta búsqueda ("Dame otra") viaja en el state de la entrada del historial: se conserva al volver
// del detalle o al recargar, y una búsqueda nueva o un link compartido arrancan de cero.
export const readShown = (state: unknown): string[] => {
  const shown = (state as { shown?: unknown } | null)?.shown;
  if (!Array.isArray(shown)) return [];
  return shown
    .filter((id): id is string => typeof id === "string" && /^[0-9a-f]{24}$/.test(id))
    .slice(-EXCLUDE_MAX);
};

// El aviso cuando se aflojó un filtro para completar.
export const relaxedNotice = (relaxed: RelaxedFilter[]): string | null => {
  if (relaxed.includes("mood")) {
    return "No encontramos tantas con ese tiempo y esas ganas, sumamos algunas parecidas.";
  }
  return relaxed.includes("time")
    ? "No encontramos tantas con ese tiempo, sumamos algunas parecidas."
    : null;
};
