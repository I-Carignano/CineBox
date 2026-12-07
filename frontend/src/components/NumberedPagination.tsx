// Paginación numerada de Descubrir (DF57): "Mostrando X–Y de Z" y, abajo, Anterior · 1 … 4 5 6 … 20 · Siguiente.
// Todo sale del `meta` del backend (page, limit, total, totalPages): la página es real, no un scroll infinito.
// En celular Anterior / Siguiente quedan solo con la flecha (el texto sigue para lectores de pantalla) para que
// entren los números en 375 px. Sin números si hay una sola página; el "Mostrando" se ve siempre.
import { pageItems } from "../lib/discover";
import { ChevronLeftIcon, ChevronRightIcon } from "./ui/icons";

interface NumberedPaginationProps {
  page: number;
  totalPages: number;
  total: number;
  limit: number;
  onChange: (page: number) => void;
}

const baseClass =
  "inline-flex h-9 min-w-8 items-center justify-center gap-1 rounded-lg border px-2 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-40";
const idleClass = "border-border bg-surface text-text hover:border-gold hover:text-gold";

export const NumberedPagination = ({
  page,
  totalPages,
  total,
  limit,
  onChange,
}: NumberedPaginationProps) => {
  if (total === 0) return null;
  const from = (page - 1) * limit + 1;
  const to = Math.min(page * limit, total);

  return (
    <div className="flex flex-col items-center gap-3">
      <p role="status" className="text-sm text-muted">
        Mostrando {from}–{to} de {total}
      </p>
      {totalPages > 1 && (
        <nav aria-label="Paginación" className="flex items-center justify-center gap-1 sm:gap-2">
          <button
            type="button"
            onClick={() => onChange(page - 1)}
            disabled={page <= 1}
            className={`${baseClass} ${idleClass} sm:px-3`}
          >
            <ChevronLeftIcon className="size-4" />
            <span className="sr-only sm:not-sr-only">Anterior</span>
          </button>
          {pageItems(page, totalPages).map((item) =>
            typeof item === "string" ? (
              <span key={item} aria-hidden="true" className="px-1 text-muted">
                …
              </span>
            ) : (
              <button
                key={item}
                type="button"
                onClick={() => onChange(item)}
                aria-label={`Página ${item}`}
                aria-current={item === page ? "page" : undefined}
                className={`${baseClass} ${item === page ? "border-gold bg-gold text-on-gold" : idleClass}`}
              >
                {item}
              </button>
            ),
          )}
          <button
            type="button"
            onClick={() => onChange(page + 1)}
            disabled={page >= totalPages}
            className={`${baseClass} ${idleClass} sm:px-3`}
          >
            <span className="sr-only sm:not-sr-only">Siguiente</span>
            <ChevronRightIcon className="size-4" />
          </button>
        </nav>
      )}
    </div>
  );
};
