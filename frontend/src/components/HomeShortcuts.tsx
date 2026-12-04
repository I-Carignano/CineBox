// Los dos accesos grandes del inicio (F9). Todavía no existen (llegan en otros PRs): son tarjetas informativas con
// "Próximamente", sin link, así nada lleva a una página rota.
import { LayersIcon, SparklesIcon } from "./ui/icons";

const SHORTCUTS = [
  {
    title: "Modo deslizar",
    description: "Un póster por vez: calificá o guardá lo que ves y descubrí qué te falta.",
    icon: LayersIcon,
  },
  {
    title: "¿Qué veo hoy?",
    description: "Contanos qué ganas tenés y cuánto tiempo, y te sugerimos algo.",
    icon: SparklesIcon,
  },
];

export const HomeShortcuts = () => (
  <ul aria-label="Próximas funciones" className="grid gap-3 md:grid-cols-2">
    {SHORTCUTS.map(({ title, description, icon: Icon }) => (
      <li
        key={title}
        className="flex items-center gap-4 rounded-xl border border-gold/40 bg-surface p-4"
      >
        <span className="flex size-12 shrink-0 items-center justify-center rounded-[10px] bg-gold text-on-gold">
          <Icon className="size-6" />
        </span>
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <h2 className="font-semibold">{title}</h2>
            <span className="rounded-full bg-gold-soft px-2 py-0.5 text-xs font-medium text-gold">
              Próximamente
            </span>
          </div>
          <p className="text-sm text-muted">{description}</p>
        </div>
      </li>
    ))}
  </ul>
);
