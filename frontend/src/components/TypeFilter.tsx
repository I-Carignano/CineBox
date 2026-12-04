// Selector Todo / Películas / Series (DISENO §6: pestañas por tipo). Es un grupo de botones con aria-pressed:
// cambia el filtro del listado que tiene abajo. undefined = Todo.
import { TITLE_TYPES, TYPE_PLURAL_LABELS, type TitleType } from "../lib/titles";

interface TypeFilterProps {
  value: TitleType | undefined;
  onChange: (type: TitleType | undefined) => void;
  // Nombre accesible, para cuando hay más de un selector en la página
  label?: string;
}

const OPTIONS: { value: TitleType | undefined; label: string }[] = [
  { value: undefined, label: "Todo" },
  ...TITLE_TYPES.map((type) => ({ value: type, label: TYPE_PLURAL_LABELS[type] })),
];

export const TypeFilter = ({ value, onChange, label = "Tipo" }: TypeFilterProps) => (
  <div
    role="group"
    aria-label={label}
    className="flex gap-1 rounded-xl border border-border bg-surface p-1"
  >
    {OPTIONS.map((option) => {
      const active = option.value === value;
      return (
        <button
          key={option.label}
          type="button"
          aria-pressed={active}
          onClick={() => onChange(option.value)}
          className={`rounded-lg px-4 py-1.5 text-sm font-medium transition ${
            active ? "bg-gold-soft text-gold" : "text-muted hover:bg-surface-2 hover:text-text"
          }`}
        >
          {option.label}
        </button>
      );
    })}
  </div>
);
