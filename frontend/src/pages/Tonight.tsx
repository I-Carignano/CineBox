// Page "/que-veo-hoy" (F10, DF55), pública: 3 preguntas de a una y un título para ver hoy. Las respuestas van en la
// URL (?type=&mood=&time=): el resultado se puede compartir y "atrás" vuelve a la pregunta anterior. Con sesión, el
// backend saca lo que ya viste y ordena según tus gustos.
import { useLayoutEffect } from "react";
import { useLocation, useNavigationType, useSearchParams } from "react-router";
import { QuizQuestion } from "../components/QuizQuestion";
import { QuizResult } from "../components/QuizResult";
import { useGoBack } from "../hooks/useGoBack";
import { answerParams, QUIZ_LENGTH, quizSteps, readAnswers, type QuizAnswers } from "../lib/quiz";

export const Tonight = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { key } = useLocation();
  const navigationType = useNavigationType();
  const chosen = readAnswers(searchParams);
  const values = chosen.map((option) => option.value);
  const done = chosen.length === QUIZ_LENGTH;
  const step = done ? null : quizSteps(values[0])[chosen.length];
  // Sin historial (link directo a una pregunta), "anterior" saca la última respuesta.
  const goBack = useGoBack(`/que-veo-hoy?${answerParams(values.slice(0, -1))}`);

  // Cada pregunta y cada tanda arrancan arriba: la página es la misma y el Layout no mueve el scroll. Al volver
  // atrás no se toca (lo recupera useScrollMemory).
  useLayoutEffect(() => {
    if (navigationType !== "POP") window.scrollTo(0, 0);
  }, [key, navigationType]);

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-4">
      <div className="text-center">
        <h1 className="text-2xl font-bold sm:text-3xl">¿Qué veo hoy?</h1>
        <p className="text-sm text-muted">
          {done
            ? chosen.map((option) => option.summary ?? option.label).join(" · ")
            : "Respondé 3 preguntas y te decimos qué ver."}
        </p>
      </div>
      <p className="sr-only" aria-live="polite">
        {step ? `Pregunta ${chosen.length + 1} de ${QUIZ_LENGTH}: ${step.question}` : ""}
      </p>
      {step ? (
        <QuizQuestion
          number={chosen.length + 1}
          step={step}
          // Cada respuesta suma una entrada al historial: "atrás" vuelve a la pregunta anterior.
          onChoose={(value) => setSearchParams(answerParams([...values, value]))}
          onBack={chosen.length > 0 ? goBack : undefined}
        />
      ) : (
        <QuizResult
          // readAnswers ya validó que cada valor sea de su pregunta.
          answers={{ type: values[0], mood: values[1], time: values[2] } as QuizAnswers}
          from={`/que-veo-hoy?${answerParams(values)}`}
          onRestart={() => setSearchParams({})}
        />
      )}
    </div>
  );
};
