// Acceso grande del inicio al Modo deslizar (F10, DF52). Sin sesión, la ruta manda a /login y después vuelve.
// ¿Qué veo hoy? tiene su banner (HomeQuizBanner).
import { Link } from "react-router";
import { ChevronRightIcon, LayersIcon } from "./ui/icons";

export const HomeShortcuts = () => (
  <Link
    to="/deslizar"
    className="group flex items-center gap-4 rounded-xl border border-gold/40 bg-surface p-4 transition hover:border-gold hover:bg-surface-2"
  >
    <span className="flex size-12 shrink-0 items-center justify-center rounded-[10px] bg-gold text-on-gold">
      <LayersIcon className="size-6" />
    </span>
    <div className="flex min-w-0 flex-1 flex-col gap-1">
      <h2 className="font-semibold group-hover:text-gold">Modo deslizar</h2>
      <p className="text-sm text-muted">
        Un póster por vez: marcá lo que te gusta, lo que ya viste y lo que querés ver.
      </p>
    </div>
    <ChevronRightIcon className="size-5 shrink-0 text-gold" />
  </Link>
);
