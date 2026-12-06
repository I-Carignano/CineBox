// Buscador de títulos del panel de admin (DF60): un campo con sugerencias (GET /titulos?search=, con debounce) para
// elegir un título al crear una reseña o al agregar uno a una lista. Solo trae títulos activos (el backend no deja
// calificar ni agregar a una lista uno dado de baja). Al elegir uno llama a onPick y vacía el campo.
import { skipToken } from "@reduxjs/toolkit/query";
import { useEffect, useId, useState } from "react";
import { TYPE_LABELS } from "../lib/titles";
import { useGetTitlesQuery } from "../store/api";
import type { Title } from "../types/title";

const DEBOUNCE_MS = 300;

interface TitleSearchProps {
  label?: string;
  placeholder?: string;
  // Títulos que no se ofrecen (ya elegidos).
  excludeIds?: string[];
  error?: string;
  onPick: (title: Title) => void;
}

export const TitleSearch = ({
  label = "Buscar título",
  placeholder = "Ej: Matrix, Breaking Bad...",
  excludeIds = [],
  error,
  onPick,
}: TitleSearchProps) => {
  const inputId = useId();
  const errorId = `${inputId}-error`;
  const [text, setText] = useState("");
  const [search, setSearch] = useState("");

  useEffect(() => {
    const timer = setTimeout(() => setSearch(text.trim()), DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [text]);

  const { data, isFetching } = useGetTitlesQuery(
    search ? { search, page: 1, limit: 8, sortBy: "title", sortOrder: "asc" } : skipToken,
  );
  // Al borrar el texto no se muestra lo anterior (skipToken conserva el último resultado).
  const results = search && text.trim() ? (data?.data ?? []).filter((t) => !excludeIds.includes(t._id)) : [];
  const open = !!search && !!text.trim();

  return (
    <div className="relative flex flex-col gap-1 text-sm text-text">
      <label htmlFor={inputId}>{label}</label>
      <input
        id={inputId}
        type="search"
        value={text}
        onChange={(event) => setText(event.target.value)}
        placeholder={placeholder}
        maxLength={100}
        autoComplete="off"
        aria-invalid={!!error}
        aria-describedby={error ? errorId : undefined}
        className="rounded border border-border bg-surface px-3 py-2 aria-invalid:border-danger"
      />
      {error && (
        <span id={errorId} className="text-xs text-danger">
          {error}
        </span>
      )}
      {open && (
        <ul
          aria-label="Títulos encontrados"
          className="absolute top-full right-0 left-0 z-10 mt-1 max-h-60 overflow-y-auto rounded-xl border border-border bg-surface-2 shadow-xl"
        >
          {isFetching && !data ? (
            <li className="px-3 py-2 text-muted">Buscando...</li>
          ) : results.length > 0 ? (
            results.map((title) => (
              <li key={title._id}>
                <button
                  type="button"
                  onClick={() => {
                    onPick(title);
                    setText("");
                    setSearch("");
                  }}
                  className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left hover:bg-surface hover:text-gold"
                >
                  <span className="min-w-0 break-words">{title.title}</span>
                  <span className="shrink-0 text-xs text-muted">{TYPE_LABELS[title.type]}</span>
                </button>
              </li>
            ))
          ) : (
            <li className="px-3 py-2 text-muted">No hay títulos con ese nombre.</li>
          )}
        </ul>
      )}
    </div>
  );
};
