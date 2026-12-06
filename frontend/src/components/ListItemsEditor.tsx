// Títulos de una lista dentro del formulario del admin (DF60): buscador para agregar (con una nota opcional) y la
// lista de lo que ya tiene, con "Quitar". No sabe de dónde salen los datos: al CREAR una lista el padre los guarda
// en memoria hasta el "Crear lista"; al EDITAR, el padre llama a la API en cada agregar o quitar (se ve enseguida).
import { useId, useState } from "react";
import { ITEM_NOTE_MAX, itemsLabel } from "../lib/lists";
import { TYPE_LABELS, type TitleType } from "../lib/titles";
import type { Title } from "../types/title";
import { TitleSearch } from "./TitleSearch";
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
  // false = no se pudo agregar: el título elegido queda para reintentar.
  onAdd: (title: Title, note: string) => boolean | Promise<boolean>;
  onRemove: (item: EditorItem) => void | Promise<void>;
}

export const ListItemsEditor = ({ items, busy = false, onAdd, onRemove }: ListItemsEditorProps) => {
  const noteId = useId();
  // Título elegido que todavía no se agregó: se le puede poner una nota.
  const [pending, setPending] = useState<Title | null>(null);
  const [note, setNote] = useState("");

  const handleAdd = async () => {
    if (!pending) return;
    if ((await onAdd(pending, note.trim())) === false) return;
    setPending(null);
    setNote("");
  };

  return (
    <section aria-label="Títulos de la lista" className="flex flex-col gap-3">
      <h3 className="text-sm font-medium text-text">
        Títulos <span className="text-muted">({itemsLabel(items.length)})</span>
      </h3>

      {pending ? (
        <div className="flex flex-col gap-2 rounded-xl border border-border bg-surface-2 p-3 text-sm">
          <p>
            Agregar <strong className="break-words">{pending.title}</strong>{" "}
            <span className="text-muted">({TYPE_LABELS[pending.type]})</span>
          </p>
          <div className="flex flex-col gap-1">
            <label htmlFor={noteId} className="text-muted">
              Nota (opcional, {note.length}/{ITEM_NOTE_MAX})
            </label>
            <input
              id={noteId}
              type="text"
              value={note}
              onChange={(event) => setNote(event.target.value)}
              maxLength={ITEM_NOTE_MAX}
              placeholder="Ej: la de arranque"
              className="rounded border border-border bg-surface px-3 py-2"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={busy}
              onClick={() => {
                setPending(null);
                setNote("");
              }}
            >
              Cancelar
            </Button>
            <Button size="sm" loading={busy} onClick={handleAdd}>
              {busy ? "Agregando..." : "Agregar"}
            </Button>
          </div>
        </div>
      ) : (
        <TitleSearch
          label="Agregar un título"
          excludeIds={items.map((item) => item.titleId)}
          onPick={setPending}
        />
      )}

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
                  {item.note && ` · ${item.note}`}
                </p>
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
    </section>
  );
};
