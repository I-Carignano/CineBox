// Títulos de una lista dentro de un formulario (DF60, DF62): el botón "+ Agregar títulos" (ARRIBA de la lista) abre el
// selector con pósters en modo múltiple (TitlePicker) y debajo van los títulos que ya tiene, con "Quitar". No sabe de
// dónde salen los datos: al CREAR una lista el padre los guarda en memoria hasta el "Crear lista" (y, con onNoteChange,
// se les puede escribir una nota); al EDITAR, el padre llama a la API (se ve enseguida).
import { useState } from "react";
import { ITEM_NOTE_MAX, itemsLabel } from "../lib/lists";
import { TYPE_LABELS, type TitleType } from "../lib/titles";
import type { Title } from "../types/title";
import { TitlePicker } from "./TitlePicker";
import { Button } from "./ui/Button";
import { Poster } from "./ui/Poster";

export interface EditorItem {
  titleId: string;
  title: string;
  type: TitleType;
  posterUrl: string | null;
  note: string | null;
}

interface ListItemsEditorProps {
  items: EditorItem[];
  // true mientras se guarda un cambio: no se puede tocar nada más.
  busy?: boolean;
  // Al confirmar el selector, con TODOS los títulos marcados. El selector se cierra cuando termina.
  onAddMany: (titles: Title[]) => void | Promise<void>;
  onRemove: (item: EditorItem) => void | Promise<void>;
  // Solo cuando la lista todavía no existe: la nota de un título que se arma en memoria.
  onNoteChange?: (titleId: string, note: string) => void;
}

export const ListItemsEditor = ({
  items,
  busy = false,
  onAddMany,
  onRemove,
  onNoteChange,
}: ListItemsEditorProps) => {
  const [picking, setPicking] = useState(false);

  return (
    <section aria-label="Títulos de la lista" className="flex flex-col gap-3">
      <h3 className="text-sm font-medium text-text">
        Títulos <span className="text-muted">({itemsLabel(items.length)})</span>
      </h3>

      <div>
        <Button variant="secondary" size="sm" disabled={busy} onClick={() => setPicking(true)}>
          + Agregar títulos
        </Button>
      </div>

      {items.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border p-4 text-center text-sm text-muted">
          Todavía no tiene títulos.
        </p>
      ) : (
        <ul className="flex max-h-64 flex-col divide-y divide-border overflow-y-auto rounded-xl border border-border">
          {items.map((item) => (
            <li key={item.titleId} className="flex items-center gap-3 p-2">
              <Poster
                title={item.title}
                src={item.posterUrl ?? undefined}
                className="w-9 shrink-0 rounded"
              />
              <div className="min-w-0 flex-1 text-sm">
                <p className="font-medium break-words">{item.title}</p>
                <p className="text-xs text-muted">
                  {TYPE_LABELS[item.type]}
                  {!onNoteChange && item.note && ` · ${item.note}`}
                </p>
                {onNoteChange && (
                  <input
                    type="text"
                    value={item.note ?? ""}
                    onChange={(event) => onNoteChange(item.titleId, event.target.value)}
                    maxLength={ITEM_NOTE_MAX}
                    aria-label={`Nota para ${item.title} (opcional)`}
                    placeholder="Nota (opcional). Ej: la de arranque"
                    className="mt-1 w-full rounded border border-border bg-surface px-2 py-1 text-xs"
                  />
                )}
              </div>
              <Button
                variant="secondary"
                size="sm"
                disabled={busy}
                onClick={() => onRemove(item)}
                aria-label={`Quitar ${item.title} de la lista`}
                className="border-danger/60 text-red-400 hover:bg-danger/10"
              >
                Quitar
              </Button>
            </li>
          ))}
        </ul>
      )}

      {picking && (
        <TitlePicker
          mode="multiple"
          heading="Agregar títulos a la lista"
          disabledIds={items.map((item) => item.titleId)}
          disabledLabel="Ya en la lista"
          onConfirm={async (titles) => {
            await onAddMany(titles);
            setPicking(false);
          }}
          onClose={() => setPicking(false)}
        />
      )}
    </section>
  );
};
