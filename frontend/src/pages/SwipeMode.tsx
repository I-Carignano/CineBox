// Page "/deslizar" (F10, DF52), solo con sesión: los títulos de a uno. En cada tarjeta se marca lo que se quiera y
// después se pasa a otra: botones, arrastre y teclado (flechas, Z o Backspace y 1 a 4). El chip elegido va en la URL
// (?type=movie), así al volver del detalle queda.
import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { AddToListModal } from "../components/AddToListModal";
import { SwipeCard } from "../components/SwipeCard";
import { SwipeMarks, SwipeMoves } from "../components/SwipeControls";
import { TypeFilter } from "../components/TypeFilter";
import { Button } from "../components/ui/Button";
import { buttonClasses } from "../components/ui/button-classes";
import { EmptyState } from "../components/ui/EmptyState";
import { ErrorState } from "../components/ui/ErrorState";
import { LayersIcon, SparklesIcon } from "../components/ui/icons";
import { Poster } from "../components/ui/Poster";
import { Skeleton } from "../components/ui/Skeleton";
import { WatchedModal } from "../components/WatchedModal";
import { useSwipeDeck } from "../hooks/useSwipeDeck";
import { useSwipeMarks } from "../hooks/useSwipeMarks";
import { prefersReducedMotion } from "../lib/motion";
import { MARK_BUTTONS, watchedChanges, type Direction, type MarkButton } from "../lib/swipe";
import { TITLE_TYPES, TYPE_LABELS, type TitleType } from "../lib/titles";

// Lo que dura la salida de la tarjeta (la transición de SwipeCard).
const LEAVE_MS = 200;

// Alto de la tarjeta: lo que sobra de la pantalla, para que los botones entren sin scrollear.
const STAGE_CLASS =
  "relative aspect-[2/3] h-[clamp(16rem,calc(100dvh-28rem),34rem)] md:h-[clamp(16rem,calc(100dvh-27rem),34rem)]";

export const SwipeMode = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const type: TitleType | undefined = TITLE_TYPES.find((item) => item === searchParams.get("type"));
  const deck = useSwipeDeck(type ?? "all");
  const { current, following } = deck;
  const marks = useSwipeMarks(current?.id);
  const from = type ? `/deslizar?type=${type}` : "/deslizar";

  const [leaving, setLeaving] = useState<Direction | null>(null);
  const [dialog, setDialog] = useState<"watched" | "list" | null>(null);
  const busy = !current || leaving !== null;

  // replace: cambiar de chip no suma entradas al historial.
  const setType = (value: TitleType | undefined) =>
    setSearchParams(value ? { type: value } : {}, { replace: true });

  // Pasa a la siguiente: anima la salida hacia ese lado (si se puede) y recién ahí cambia.
  const advance = (direction: Direction = "right") => {
    if (busy) return;
    if (prefersReducedMotion()) {
      deck.next(current);
      return;
    }
    setLeaving(direction);
    window.setTimeout(() => {
      deck.next(current);
      setLeaving(null);
    }, LEAVE_MS);
  };

  // Los de arriba prenden o apagan. "Ya la vi" pasa por las estrellas y "Agregar a lista", por las listas.
  const press = (button: MarkButton) => {
    if (busy || !marks.ready) return;
    if (button === "list") setDialog("list");
    else if (button === "watched") {
      // Apagarlo saca también el puntaje: puntuar es haberla visto.
      if (marks.mia?.watched) void marks.mark({ watched: false, score: null });
      else setDialog("watched");
    } else void marks.mark({ [button]: !marks.mia?.[button] });
  };

  const goBack = () => {
    if (leaving) return;
    const previous = deck.back();
    // Si era de otro chip, se vuelve a ese para que la tarjeta se vea.
    if (previous && previous !== (type ?? "all")) {
      setType(previous === "all" ? undefined : previous);
    }
  };

  // Flechas, Z, Backspace y 1 a 4. No se usan si el foco está en un control que ya las usa o si hay un modal abierto.
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target as Element;
      if (target.closest?.("input, textarea, select, [role=slider]")) return;
      if (document.querySelector("dialog[open]")) return;
      const button = MARK_BUTTONS[Number(event.key) - 1];
      if (event.key.toLowerCase() === "z" || event.key === "Backspace") goBack();
      else if (event.key === "ArrowRight") advance("right");
      else if (event.key === "ArrowLeft") advance("left");
      else if (button) press(button);
      else return;
      event.preventDefault();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  });

  const renderStage = () => {
    if (deck.status === "loading") {
      return (
        <div className={STAGE_CLASS} role="status">
          <span className="sr-only">Cargando títulos...</span>
          <Skeleton className="size-full rounded-2xl" />
        </div>
      );
    }
    if (deck.status === "error") {
      return (
        <div className="w-full">
          <ErrorState
            title="No se pudieron cargar los títulos"
            message={deck.errorMessage}
            onRetry={deck.retry}
            retrying={deck.retrying}
          />
        </div>
      );
    }
    if (deck.status === "empty") {
      return (
        <div className="w-full">
          <EmptyState
            title="Ya viste todo por ahora"
            description={
              deck.canGoBack
                ? 'No quedan títulos nuevos. Con "Deshacer" volvés a los que ya pasaste.'
                : "No quedan títulos sin marcar. Volvé más adelante para ver los nuevos estrenos."
            }
            icon={<LayersIcon className="size-6" />}
            action={
              <Link to="/titulos" className={buttonClasses("secondary", "sm")}>
                Ir al catálogo
              </Link>
            }
          />
        </div>
      );
    }
    return (
      <div className={STAGE_CLASS}>
        {/* La que sigue, detrás: se asoma al arrastrar y su póster ya queda cargado. */}
        {following && (
          <div
            aria-hidden="true"
            className="absolute inset-0 overflow-hidden rounded-2xl opacity-40"
          >
            <Poster
              key={following.id}
              title={following.title}
              src={following.posterUrl ?? undefined}
              placeholder={TYPE_LABELS[following.type]}
              className="size-full rounded-none"
            />
          </div>
        )}
        {/* key: cada título arranca con su propia tarjeta, sin arrastre ni error de imagen del anterior. */}
        <SwipeCard
          key={current.id}
          card={current}
          from={from}
          leaving={leaving}
          onSwipe={advance}
        />
      </div>
    );
  };

  return (
    <div className="mx-auto flex w-full max-w-sm flex-col items-center gap-3">
      <div className="text-center">
        <h1 className="text-2xl font-bold">Modo deslizar</h1>
        <p className="text-sm text-muted">Marcá lo que ves y mejoran tus recomendaciones.</p>
      </div>
      <TypeFilter value={type} onChange={setType} />
      {/* Cómo se armó el mazo (DF70, DF71). Sin nada hasta que llega el primer lote. */}
      {deck.personalized !== null && (
        <p className="flex items-center gap-1.5 text-center text-xs text-muted">
          <SparklesIcon className="size-3.5 shrink-0 text-gold" />
          {deck.personalized
            ? "Elegido según tus gustos"
            : "Títulos destacados de todas las épocas"}
        </p>
      )}
      {renderStage()}
      <p className="sr-only" aria-live="polite">
        {current ? `Ahora: ${current.title}` : ""}
      </p>
      <SwipeMarks
        mia={marks.mia}
        inList={marks.inList}
        disabled={busy || !marks.ready}
        onPress={press}
      />
      {marks.failed && (
        <p role="alert" className="flex items-center gap-2 text-sm text-red-300">
          No se pudieron cargar tus marcas.
          <Button variant="secondary" size="sm" onClick={marks.retry}>
            Reintentar
          </Button>
        </p>
      )}
      <SwipeMoves
        disabled={busy}
        canGoBack={deck.canGoBack && leaving === null}
        onBack={goBack}
        onNext={() => advance()}
      />
      <p className="hidden text-center text-xs text-muted md:block">
        ← → siguiente · Z deshacer · 1 a 4 marcar
      </p>
      {dialog === "watched" && current && (
        <WatchedModal
          titleName={current.title}
          initialScore={marks.mia?.score}
          onClose={() => setDialog(null)}
          onConfirm={(score) => {
            setDialog(null);
            void marks.mark(watchedChanges(score, marks.mia?.score));
          }}
        />
      )}
      {dialog === "list" && current && (
        <AddToListModal
          titleId={current.id}
          titleName={current.title}
          onClose={() => setDialog(null)}
        />
      )}
    </div>
  );
};
