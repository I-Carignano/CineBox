// Una de las 3 preguntas de ¿Qué veo hoy? (F10, DF55): indicador de paso, volver a la anterior y las opciones como
// tarjetas grandes (en celular, en fila; desde 640 px, en columnas). Elegir una pasa a la siguiente.
import { QUIZ_LENGTH, type QuizStep } from "../lib/quiz";
import { ChevronLeftIcon } from "./ui/icons";

const GRID: Record<QuizStep["param"], string> = {
  type: "mx-auto w-full sm:max-w-xl sm:grid-cols-2",
  mood: "sm:grid-cols-2 lg:grid-cols-5",
  time: "sm:grid-cols-3",
};

interface QuizQuestionProps {
  // 1, 2 o 3
  number: number;
  step: QuizStep;
  onChoose: (value: string) => void;
  // Sin él (primera pregunta) no hay botón para volver
  onBack?: () => void;
}

export const QuizQuestion = ({ number, step, onChoose, onBack }: QuizQuestionProps) => (
  <section aria-labelledby="quiz-question" className="flex flex-col gap-4">
    <div className="flex min-h-9 items-center justify-between gap-3 text-sm text-muted">
      {onBack ? (
        <button
          type="button"
          onClick={onBack}
          className="-ml-2 flex items-center gap-1 rounded-lg px-2 py-1.5 transition hover:bg-surface-2 hover:text-text"
        >
          <ChevronLeftIcon className="size-4" />
          Pregunta anterior
        </button>
      ) : (
        <span />
      )}
      <p>
        {number} de {QUIZ_LENGTH}
      </p>
    </div>
    {/* Decorativa: el paso ya está en texto. */}
    <div aria-hidden="true" className="flex gap-1.5">
      {Array.from({ length: QUIZ_LENGTH }, (_, index) => (
        <span
          key={index}
          className={`h-1.5 flex-1 rounded-full ${index < number ? "bg-gold" : "bg-surface-2"}`}
        />
      ))}
    </div>
    <h2 id="quiz-question" className="text-center text-xl font-semibold sm:text-2xl">
      {step.question}
    </h2>
    <ul className={`grid gap-3 ${GRID[step.param]}`}>
      {step.options.map((option) => (
        <li key={option.value}>
          <button
            type="button"
            onClick={() => onChoose(option.value)}
            className="flex size-full items-center gap-4 rounded-xl border border-border bg-surface p-4 text-left transition hover:border-gold hover:bg-surface-2 sm:flex-col sm:justify-center sm:gap-3 sm:px-3 sm:py-8 sm:text-center"
          >
            <span aria-hidden="true" className="text-3xl sm:text-5xl">
              {option.emoji}
            </span>
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="text-lg font-semibold">{option.label}</span>
              <span className="text-sm text-muted">{option.hint}</span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  </section>
);
