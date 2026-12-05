// Banner "¿No sabés qué ver?" del inicio (F9): adelanta ¿Qué veo hoy? (F10). Hasta que exista, el botón va
// deshabilitado y con "Próximamente".
import { Button } from "./ui/Button";
import { SparklesIcon } from "./ui/icons";

export const HomeQuizBanner = () => (
  <section
    aria-labelledby="quiz-banner-title"
    className="flex flex-col gap-4 rounded-2xl border border-gold/40 bg-surface bg-linear-to-r from-gold-soft to-transparent p-5 sm:flex-row sm:items-center sm:justify-between sm:p-8"
  >
    <div className="flex min-w-0 items-start gap-4">
      <span className="flex size-12 shrink-0 items-center justify-center rounded-[10px] bg-gold text-on-gold">
        <SparklesIcon className="size-6" />
      </span>
      <div className="flex min-w-0 flex-col gap-1">
        <h2 id="quiz-banner-title" className="text-xl font-semibold sm:text-2xl">
          ¿No sabés qué ver?
        </h2>
        <p className="text-sm text-muted sm:text-base">
          Respondé 3 preguntas y te decimos qué ver hoy
        </p>
      </div>
    </div>
    <div className="flex shrink-0 items-center gap-3">
      <Button disabled aria-describedby="quiz-banner-soon" className="sm:px-8">
        Probar
      </Button>
      <span
        id="quiz-banner-soon"
        className="rounded-full bg-gold-soft px-2 py-0.5 text-xs font-medium text-gold"
      >
        Próximamente
      </span>
    </div>
  </section>
);
