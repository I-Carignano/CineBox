// Resultado de ¿Qué veo hoy? (F10, DF55): el título principal, hasta 3 alternativas y "Dame otra", que vuelve a
// pedir sin lo ya mostrado. Con sus estados de carga, error y "ya te mostramos todo".
import { skipToken } from "@reduxjs/toolkit/query";
import { Link, useLocation, useSearchParams } from "react-router";
import { getErrorMessage } from "../lib/api";
import { useSession } from "../lib/auth-client";
import { readShown, relaxedNotice, type QuizAnswers } from "../lib/quiz";
import { EXCLUDE_MAX } from "../lib/swipe";
import { GENRE_LABELS } from "../lib/titles";
import { useGetQuizPickQuery } from "../store/api";
import type { Because } from "../types/home";
import { QuizMainCard } from "./QuizMainCard";
import { HomeTitleCard, TitleCardSkeleton } from "./TitleCard";
import { Button } from "./ui/Button";
import { EmptyState } from "./ui/EmptyState";
import { ErrorState } from "./ui/ErrorState";
import { SparklesIcon } from "./ui/icons";
import { Skeleton } from "./ui/Skeleton";

// 3 en una fila: en celular se reparten el ancho; desde 640 px, del tamaño de las cards del resto de la app.
const ALTERNATIVES_CLASS =
  "grid grid-cols-3 gap-3 sm:grid-cols-[repeat(3,11rem)] sm:justify-center sm:gap-4";

// Misma forma que el resultado: la tarjeta grande y las 3 de abajo.
const QuizSkeleton = () => (
  <div className="flex flex-col gap-4">
    <p role="status" className="sr-only">
      Buscando qué ver...
    </p>
    <div className="grid overflow-hidden rounded-2xl border border-border bg-surface md:grid-cols-[3fr_2fr]">
      <Skeleton className="aspect-video rounded-none md:aspect-auto md:min-h-80" />
      <div className="flex flex-col gap-3 p-4 md:p-6">
        <Skeleton className="h-8 w-3/4" />
        <Skeleton className="h-4 w-1/2" />
        <Skeleton className="h-20 w-full" />
        <Skeleton className="h-10 w-full" />
      </div>
    </div>
    <div className={ALTERNATIVES_CLASS}>
      <TitleCardSkeleton />
      <TitleCardSkeleton />
      <TitleCardSkeleton />
    </div>
  </div>
);

// "Porque te gustó El Padrino" (DF70): el título es un link al detalle. El texto viene armado del backend; se parte para
// que solo el nombre sea link (si no terminara en el título, se muestra entero, sin link).
const BecauseLine = ({ because, from }: { because: Because; from: string }) => {
  const prefix = because.text.endsWith(because.title)
    ? because.text.slice(0, -because.title.length).trimEnd()
    : null;
  return (
    <p className="flex items-start justify-center gap-1.5 text-center text-sm text-muted">
      <SparklesIcon className="mt-0.5 size-4 shrink-0 text-gold" />
      <span className="min-w-0 wrap-anywhere">
        {prefix === null ? (
          because.text
        ) : (
          <>
            {prefix}{" "}
            <Link
              to={`/titulos/${because.titleId}`}
              state={{ from }}
              className="text-gold underline-offset-2 hover:underline"
            >
              {because.title}
            </Link>
          </>
        )}
      </span>
    </p>
  );
};

interface QuizResultProps {
  answers: QuizAnswers;
  // Ruta (con las respuestas) a la que vuelve el "Volver" del detalle
  from: string;
  // "Cambiar respuestas": vuelve a la pregunta 1
  onRestart: () => void;
}

export const QuizResult = ({ answers, from, onRestart }: QuizResultProps) => {
  const { data: session, isPending } = useSession();
  const { state } = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const shown = readShown(state);
  // Hasta saber quién mira no se pide. currentData: nunca se ve la tanda anterior como si fuera la nueva.
  const { currentData, error, isFetching, refetch } = useGetQuizPickQuery(
    isPending ? skipToken : { ...answers, exclude: shown, viewer: session?.user.id },
  );

  // replace: "atrás" vuelve a las preguntas, no pasa tanda por tanda.
  const showFrom = (exclude: string[]) =>
    setSearchParams(searchParams, { replace: true, state: { shown: exclude } });

  const restartButton = (
    <Button variant="secondary" onClick={onRestart}>
      Cambiar respuestas
    </Button>
  );

  if (!currentData) {
    if (!error) return <QuizSkeleton />;
    return (
      <div className="flex flex-col items-center gap-3">
        <div className="w-full">
          <ErrorState message={getErrorMessage(error)} onRetry={refetch} retrying={isFetching} />
        </div>
        {restartButton}
      </div>
    );
  }

  const { main, alternatives } = currentData.data;

  if (!main) {
    // Sin nada excluido, no queda ninguno sin ver: empezar de nuevo daría lo mismo.
    const canStartOver = shown.length > 0;
    return (
      <EmptyState
        title="Ya te mostramos todo"
        description={
          canStartOver
            ? "No quedan más títulos para esta búsqueda."
            : "Ya viste todo lo que tenemos de este tipo. Probá cambiando las respuestas."
        }
        icon={<SparklesIcon className="size-6" />}
        action={
          <div className="flex flex-wrap justify-center gap-2">
            {canStartOver && <Button onClick={() => showFrom([])}>Empezar de nuevo</Button>}
            {restartButton}
          </div>
        }
      />
    );
  }

  const notice = relaxedNotice(currentData.meta.relaxed);
  const liked = currentData.meta.basedOn.genres;
  const because = session ? currentData.meta.because : null;
  const another = () =>
    showFrom([...shown, main.id, ...alternatives.map((card) => card.id)].slice(-EXCLUDE_MAX));

  return (
    <div className="flex flex-col gap-4">
      <p className="sr-only" aria-live="polite">
        Te proponemos: {main.title}
      </p>
      {notice && (
        <p
          role="status"
          className="rounded-[10px] border border-gold/40 bg-gold-soft px-3 py-2 text-center text-sm"
        >
          {notice}
        </p>
      )}
      {because ? (
        <BecauseLine because={because} from={from} />
      ) : (
        session &&
        liked.length > 0 && (
          <p className="text-center text-sm text-muted">
            Porque te gusta:{" "}
            <span className="text-gold">
              {liked.map((genre) => GENRE_LABELS[genre]).join(", ")}
            </span>
          </p>
        )
      )}
      {/* key: cada título arranca sin el error de imagen ni el modal del anterior. */}
      <QuizMainCard key={main.id} card={main} from={from} />
      {alternatives.length > 0 && (
        <section aria-labelledby="quiz-alternatives" className="flex flex-col gap-3">
          <h2 id="quiz-alternatives" className="font-semibold sm:text-center">
            Otras opciones
          </h2>
          <ul className={ALTERNATIVES_CLASS}>
            {alternatives.map((card) => (
              <li key={card.id}>
                <HomeTitleCard card={card} from={from} />
              </li>
            ))}
          </ul>
        </section>
      )}
      <div className="flex flex-col gap-2 pt-2 sm:flex-row sm:justify-center">
        <Button onClick={another}>Dame otra</Button>
        {restartButton}
      </div>
    </div>
  );
};
