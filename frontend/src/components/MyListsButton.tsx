// Acceso rápido "Mis listas" del header (DF34), solo con sesión: botón junto al avatar (ícono + texto en
// desktop, solo ícono en celular) que abre un panel lateral con las listas propias (portada, nombre, candado si
// es privada, cantidad), link a cada una y "+ Nueva lista" (el mismo ListFormModal del perfil: al crearla lleva
// a su detalle).
// El panel es un <dialog> nativo, como Modal: el navegador maneja Escape, el foco adentro, el fondo bloqueado y
// devolver el foco al botón al cerrar. Se monta solo mientras está abierto.
import { useEffect, useId, useRef, useState } from "react";
import { Link, NavLink } from "react-router";
import { getErrorMessage } from "../lib/api";
import { itemsLabel, listPath } from "../lib/lists";
import { useGetMyListsQuery } from "../store/api";
import { ListCover } from "./ListCard";
import { ListFormModal } from "./ListFormModal";
import { Button } from "./ui/Button";
import { EmptyState } from "./ui/EmptyState";
import { ErrorState } from "./ui/ErrorState";
import { ListIcon, LockIcon, XIcon } from "./ui/icons";
import { Skeleton } from "./ui/Skeleton";

// Las primeras 50 (las más recientes primero); el resto, en la pestaña "Mis listas" del perfil.
const DRAWER_LIMIT = 50;
const PROFILE_LISTS_PATH = "/perfil?actividad=listas";

const rowClass = ({ isActive }: { isActive: boolean }) =>
  `flex items-center gap-3 rounded-lg p-2 transition hover:bg-surface-2 ${isActive ? "bg-gold-soft" : ""}`;

interface MyListsDrawerProps {
  onClose: () => void;
  onCreate: () => void;
}

const MyListsDrawer = ({ onClose, onCreate }: MyListsDrawerProps) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  // refetchOnMountOrArgChange: son datos de quien está logueado (si cambia la cuenta, no se muestra la caché).
  const { data, isLoading, isFetching, error, refetch } = useGetMyListsQuery(
    { page: 1, limit: DRAWER_LIMIT },
    { refetchOnMountOrArgChange: true },
  );

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    // React saca el <dialog> del DOM antes de esta limpieza, así que el navegador ya no devuelve el foco solo:
    // se guarda quién lo tenía (el botón "Mis listas") y se le devuelve al cerrar.
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialog.showModal();
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
      if (dialog.open) dialog.close();
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);

  const renderContent = () => {
    if (isLoading) {
      return (
        <div className="flex flex-col gap-2 p-2">
          <p role="status" className="sr-only">
            Cargando tus listas...
          </p>
          {Array.from({ length: 4 }, (_, index) => (
            <div key={index} className="flex items-center gap-3">
              <Skeleton className="aspect-[4/3] w-16 shrink-0 rounded-md" />
              <div className="flex flex-1 flex-col gap-1.5">
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-3 w-1/3" />
              </div>
            </div>
          ))}
        </div>
      );
    }
    if (error || !data) {
      return (
        <ErrorState
          title="No se pudieron cargar tus listas"
          message={getErrorMessage(error)}
          onRetry={refetch}
          retrying={isFetching}
        />
      );
    }
    if (data.data.length === 0) {
      return (
        <EmptyState
          icon={<ListIcon className="size-6" />}
          title="Todavía no armaste ninguna lista."
          description='Creá una con "+ Nueva lista" o desde el detalle de un título con "Agregar a lista".'
        />
      );
    }
    return (
      <ul
        aria-label="Tus listas"
        className={`flex flex-col gap-1 ${isFetching ? "opacity-60" : ""}`}
      >
        {data.data.map((list) => (
          <li key={list._id}>
            <NavLink to={listPath(list._id)} onClick={onClose} className={rowClass}>
              <ListCover posters={list.posters} className="w-16 shrink-0 rounded-md" />
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="flex items-center gap-1.5">
                  <span className="truncate text-sm font-medium">{list.name}</span>
                  {!list.isPublic && (
                    <>
                      <LockIcon className="size-3.5 shrink-0 text-muted" />
                      <span className="sr-only">(privada)</span>
                    </>
                  )}
                </span>
                <span className="text-xs text-muted">
                  {itemsLabel(list.itemsCount)}
                  {!list.active && (
                    <span className="text-amber-300"> · Oculta por un moderador</span>
                  )}
                </span>
              </span>
            </NavLink>
          </li>
        ))}
      </ul>
    );
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      // Escape: el navegador dispara "cancel"; el cierre lo decide el padre (desmonta el panel).
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      // El click en el fondo oscuro llega al <dialog> mismo (el contenido está en el div de adentro).
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="m-0 ml-auto h-full max-h-none w-full max-w-sm border-l border-border bg-surface p-0 text-text shadow-xl backdrop:bg-black/70"
    >
      <div className="flex h-full flex-col">
        <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
          <h2 id={titleId} className="text-lg font-semibold">
            Mis listas
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar Mis listas"
            className="rounded-lg p-2 text-muted transition hover:bg-surface-2 hover:text-text"
          >
            <XIcon />
          </button>
        </div>
        <div className="border-b border-border px-4 py-3">
          <Button onClick={onCreate} className="w-full">
            + Nueva lista
          </Button>
        </div>
        <div className="flex-1 overflow-y-auto p-2">{renderContent()}</div>
        <div className="border-t border-border px-4 py-3 text-sm">
          <Link to={PROFILE_LISTS_PATH} onClick={onClose} className="text-gold underline">
            {data && data.meta.total > DRAWER_LIMIT
              ? `Ver las ${data.meta.total} en mi perfil`
              : "Ver en mi perfil"}
          </Link>
        </div>
      </div>
    </dialog>
  );
};

export const MyListsButton = () => {
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState(false);

  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
        className="flex items-center gap-2 rounded-lg p-2 text-sm font-medium text-muted transition hover:bg-surface-2 hover:text-text md:px-3"
      >
        <ListIcon />
        {/* En celular solo el ícono: el texto queda para los lectores de pantalla. */}
        <span className="sr-only md:not-sr-only">Mis listas</span>
      </button>
      {open && (
        <MyListsDrawer
          onClose={() => setOpen(false)}
          onCreate={() => {
            setOpen(false);
            setCreating(true);
          }}
        />
      )}
      {creating && <ListFormModal onClose={() => setCreating(false)} />}
    </>
  );
};
