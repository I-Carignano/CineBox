// ABM de títulos del panel de admin (/admin): tabla con acciones; el formulario de alta/edición, las
// confirmaciones y la importación de TMDB se abren en modales. Es la ÚNICA pantalla con acciones de escritura
// sobre títulos. La ruta ya exige rol admin/superadmin y el backend responde 403 a un user.
// Baja lógica y física (DF27): pestañas Activas / Inactivas / Todas (?estado= en la URL).
//   Fila activa:   Editar · Dar de baja (baja lógica, restaurable).
//   Fila inactiva: Restaurar · Eliminar definitivamente (baja física).
import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router";
import { useTitleFilters } from "../hooks/useTitleFilters";
import { getErrorMessage } from "../lib/api";
import { formatDateTime, formatYear } from "../lib/format";
import { GENRES, GENRE_LABELS, TITLE_TYPES, TYPE_LABELS, type TitleStatus } from "../lib/titles";
import { toTitlePayload, type TitleFormValues } from "../schemas/title.schema";
import {
  useCreateTitleMutation,
  useDeleteTitleMutation,
  useDeleteTitlePermanentlyMutation,
  useGetTitlesQuery,
  useLazyGetTitleByIdQuery,
  useRestoreTitleMutation,
  useSetFeaturedMutation,
  useUpdateTitleMutation,
} from "../store/api";
import type { Title } from "../types/title";
import { Modal } from "./Modal";
import { Pagination } from "./Pagination";
import { SelectField } from "./SelectField";
import { TitleDeleteDialog, type TitleDeleteMode } from "./TitleDeleteDialog";
import { TitleForm } from "./TitleForm";
import { TmdbImportDialog } from "./TmdbImportDialog";
import { Button } from "./ui/Button";
import { Skeleton } from "./ui/Skeleton";

const DEBOUNCE_MS = 300;

const TABS: { value: TitleStatus; label: string }[] = [
  { value: "activas", label: "Activas" },
  { value: "inactivas", label: "Inactivas" },
  { value: "todas", label: "Todas" },
];

const tabClass = (active: boolean) =>
  `rounded-t px-4 py-2 text-sm font-medium transition ${
    active ? "border-b-2 border-gold text-gold" : "text-muted hover:bg-surface-2 hover:text-text"
  }`;

const actionClass = "rounded border px-2 py-1 whitespace-nowrap disabled:opacity-50";

export const TitleManager = () => {
  const { filters, setFilters, hasActiveFilters } = useTitleFilters("admin");
  // undefined en la URL = "activas" (el default del backend).
  const status: TitleStatus = filters.estado ?? "activas";
  const location = useLocation();
  const from = `${location.pathname}${location.search}`;
  const { data, isLoading, isFetching, error, refetch } = useGetTitlesQuery(filters);
  const [createTitle] = useCreateTitleMutation();
  const [updateTitle] = useUpdateTitleMutation();
  const [fetchTitle] = useLazyGetTitleByIdQuery();
  const [setFeatured] = useSetFeaturedMutation();
  const [deleteTitle, { isLoading: isSoftDeleting }] = useDeleteTitleMutation();
  const [deleteTitlePermanently, { isLoading: isPermanentDeleting }] =
    useDeleteTitlePermanentlyMutation();
  const [restoreTitle] = useRestoreTitleMutation();

  // Estado de UI de esta pantalla: no es global, se queda en useState.
  const [editing, setEditing] = useState<Title | "new" | null>(null);
  const [deleting, setDeleting] = useState<{ title: Title; mode: TitleDeleteMode } | null>(null);
  const [importing, setImporting] = useState(false);
  // La fila con una acción rápida en curso (restaurar o destacar: no piden confirmación).
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Búsqueda con debounce: el texto que se tipea pasa a la URL recién al dejar de tipear.
  const [text, setText] = useState(filters.search ?? "");
  useEffect(() => {
    const timer = setTimeout(() => {
      const search = text.trim() || undefined;
      if (search !== filters.search) setFilters({ search });
    }, DEBOUNCE_MS);
    return () => clearTimeout(timer);
    // Solo depende del texto: setFilters es nuevo en cada render y reiniciaría el timer.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);
  // Si la URL cambia desde afuera ("Limpiar filtros", "Atrás"), el input la sigue.
  useEffect(() => {
    setText(filters.search ?? "");
  }, [filters.search]);

  // Si se sacó lo último de la última página, quedó vacía: volver a la última que tenga datos.
  useEffect(() => {
    if (data && data.data.length === 0 && data.meta.total > 0 && filters.page > 1) {
      setFilters({ page: data.meta.totalPages });
    }
    // Solo reacciona a datos nuevos.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  const titles = data?.data ?? [];

  // Limpia búsqueda, tipo y género; la pestaña (?estado=) queda como está.
  const resetFilters = () => setFilters({ type: undefined, search: undefined, genre: undefined });

  const clearMessages = () => {
    setNotice(null);
    setActionError(null);
  };

  const openForm = (target: Title | "new") => {
    clearMessages();
    setEditing(target);
  };

  const changeTab = (value: TitleStatus) => {
    clearMessages();
    // "activas" no se escribe en la URL. Cambiar de pestaña vuelve a la página 1.
    setFilters({ estado: value === "activas" ? undefined : value });
  };

  // unwrap() lanza si el backend responde error: TitleForm lo atrapa y lo muestra en el formulario.
  const handleSave = async (values: TitleFormValues) => {
    const opened = editing && editing !== "new" ? editing : null;
    if (opened) {
      // El PUT es reemplazo completo: reenvía las URLs del póster y el fondo tal cual están guardadas (DF39). El
      // `opened` de la tabla pudo quedar viejo si se subió o quitó una imagen con el formulario abierto, así que se
      // vuelve a pedir el título (preferCacheValue = false) justo antes de armar el body.
      const fresh = await fetchTitle(opened._id, false).unwrap();
      await updateTitle({ id: opened._id, data: toTitlePayload(values, fresh) }).unwrap();
      setNotice(`"${values.title}" se actualizó.`);
    } else {
      await createTitle(toTitlePayload(values, null)).unwrap();
      setNotice(`"${values.title}" se creó.`);
    }
    setEditing(null);
  };

  const handleDelete = async ({ title, mode }: { title: Title; mode: TitleDeleteMode }) => {
    clearMessages();
    const result =
      mode === "soft" ? await deleteTitle(title._id) : await deleteTitlePermanently(title._id);
    setDeleting(null);
    if (result.error) {
      const action = mode === "soft" ? "dar de baja" : "eliminar definitivamente";
      setActionError(`No se pudo ${action} "${title.title}": ${getErrorMessage(result.error)}`);
      return;
    }
    setNotice(
      mode === "soft"
        ? `"${title.title}" se dio de baja: ya no aparece en el catálogo. Lo podés restaurar desde Inactivas.`
        : `"${title.title}" se eliminó definitivamente.`,
    );
  };

  const handleRestore = async (title: Title) => {
    clearMessages();
    setBusyId(title._id);
    const result = await restoreTitle(title._id);
    setBusyId(null);
    if (result.error) {
      setActionError(`No se pudo restaurar "${title.title}": ${getErrorMessage(result.error)}`);
      return;
    }
    setNotice(`"${title.title}" se restauró y volvió al catálogo.`);
  };

  const handleToggleFeatured = async (title: Title) => {
    clearMessages();
    setBusyId(title._id);
    const result = await setFeatured({ id: title._id, featured: !title.featured });
    setBusyId(null);
    if (result.error) {
      setActionError(
        `No se pudo cambiar el destacado de "${title.title}": ${getErrorMessage(result.error)}`,
      );
    }
  };

  const isFiltered = hasActiveFilters || !!filters.type || filters.page > 1;
  const emptyMessage = isFiltered
    ? "No hay títulos que coincidan con los filtros."
    : status === "inactivas"
      ? "No hay títulos dados de baja."
      : "Todavía no hay títulos. Creá uno o importá los más populares.";

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-2xl font-semibold">Administrar títulos</h2>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            onClick={() => {
              clearMessages();
              setImporting(true);
            }}
          >
            Importar títulos
          </Button>
          <Button onClick={() => openForm("new")}>+ Nuevo título</Button>
        </div>
      </div>

      {/* Pestañas de baja lógica: cada una es un ?estado= distinto (una entrada propia en la caché). */}
      <div
        role="tablist"
        aria-label="Estado de los títulos"
        className="flex gap-1 border-b border-border"
      >
        {TABS.map((tab) => (
          <button
            key={tab.value}
            type="button"
            role="tab"
            aria-selected={status === tab.value}
            onClick={() => changeTab(tab.value)}
            className={tabClass(status === tab.value)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {status === "inactivas" && (
        <p className="text-sm text-muted">
          Títulos dados de baja: no se ven en el catálogo público. Podés restaurarlos o eliminarlos
          definitivamente.
        </p>
      )}

      <form
        role="search"
        aria-label="Filtros de títulos"
        onSubmit={(event) => event.preventDefault()}
        className="grid gap-3 rounded-xl border border-border bg-surface p-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        <div className="flex flex-col gap-1 text-sm text-text sm:col-span-2">
          <label htmlFor="admin-title-search">Buscar por título o título original</label>
          <input
            id="admin-title-search"
            type="search"
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder="Ej: Matrix, The Godfather..."
            maxLength={100}
            className="rounded border border-border bg-surface px-3 py-2"
          />
        </div>
        <SelectField
          label="Tipo"
          value={filters.type ?? ""}
          onChange={(event) =>
            setFilters({ type: TITLE_TYPES.find((type) => type === event.target.value) })
          }
        >
          <option value="">Todos</option>
          {TITLE_TYPES.map((type) => (
            <option key={type} value={type}>
              {TYPE_LABELS[type]}
            </option>
          ))}
        </SelectField>
        <SelectField
          label="Género"
          value={filters.genre ?? ""}
          onChange={(event) =>
            setFilters({ genre: GENRES.find((genre) => genre === event.target.value) })
          }
        >
          <option value="">Todos</option>
          {GENRES.map((genre) => (
            <option key={genre} value={genre}>
              {GENRE_LABELS[genre]}
            </option>
          ))}
        </SelectField>
        {(hasActiveFilters || filters.type) && (
          <div className="sm:col-span-2 lg:col-span-4">
            <button type="button" onClick={resetFilters} className="text-sm text-gold underline">
              Limpiar filtros
            </button>
          </div>
        )}
      </form>

      {notice && (
        <p
          role="status"
          className="rounded border border-success/40 bg-success/10 p-3 text-sm text-green-300"
        >
          {notice}
        </p>
      )}
      {actionError && (
        <p
          role="alert"
          className="rounded border border-danger/40 bg-danger/10 p-3 text-sm text-red-300"
        >
          {actionError}
        </p>
      )}

      {error && (
        <div
          role="alert"
          className="rounded border border-danger/40 bg-danger/10 p-3 text-sm text-red-300"
        >
          No se pudieron cargar los títulos: {getErrorMessage(error)}{" "}
          <button type="button" onClick={refetch} className="font-medium underline">
            Reintentar
          </button>
        </div>
      )}

      {isLoading && (
        <div className="flex flex-col gap-2">
          <p role="status" className="sr-only">
            Cargando títulos...
          </p>
          {Array.from({ length: 6 }, (_, index) => (
            <Skeleton key={index} className="h-10 w-full" />
          ))}
        </div>
      )}

      {data && titles.length === 0 && (
        <div className="rounded-xl border border-dashed border-border bg-surface p-8 text-center">
          <p className="text-muted">{emptyMessage}</p>
          {isFiltered && (
            <button type="button" onClick={resetFilters} className="mt-2 text-gold underline">
              Limpiar filtros
            </button>
          )}
        </div>
      )}

      {data && titles.length > 0 && (
        <>
          <p role="status" className="text-sm text-muted">
            {data.meta.total} {data.meta.total === 1 ? "título" : "títulos"}
          </p>
          <div
            className={`overflow-x-auto rounded-xl border border-border bg-surface shadow-sm transition-opacity ${isFetching ? "opacity-50" : ""}`}
          >
            <table className="w-full min-w-3xl text-left text-sm">
              <caption className="sr-only">
                Títulos ({TABS.find((tab) => tab.value === status)?.label})
              </caption>
              <thead className="bg-surface-2 text-muted">
                <tr>
                  <th scope="col" className="px-3 py-2 font-medium">
                    Título
                  </th>
                  <th scope="col" className="px-3 py-2 font-medium">
                    Tipo
                  </th>
                  <th scope="col" className="px-3 py-2 font-medium">
                    Año
                  </th>
                  <th scope="col" className="px-3 py-2 font-medium">
                    Géneros
                  </th>
                  <th scope="col" className="px-3 py-2 font-medium">
                    Origen
                  </th>
                  <th scope="col" className="px-3 py-2 font-medium">
                    Destacado
                  </th>
                  <th scope="col" className="px-3 py-2 font-medium">
                    Estado
                  </th>
                  <th scope="col" className="px-3 py-2 font-medium">
                    Acciones
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {titles.map((title) => (
                  <tr key={title._id} className={title.active ? "" : "bg-amber-500/5"}>
                    <td className="px-3 py-2 font-medium">
                      <Link
                        to={`/titulos/${title._id}`}
                        state={{ from }}
                        className="hover:underline"
                      >
                        {title.title}
                      </Link>
                    </td>
                    <td className="px-3 py-2">{TYPE_LABELS[title.type]}</td>
                    <td className="px-3 py-2">
                      {title.releaseDate ? formatYear(title.releaseDate) : "—"}
                    </td>
                    <td className="px-3 py-2 text-muted">
                      {title.genres.map((genre) => GENRE_LABELS[genre]).join(", ") || "—"}
                    </td>
                    <td className="px-3 py-2">
                      {title.source === "tmdb" ? "Importado" : "Manual"}
                    </td>
                    <td className="px-3 py-2">
                      {/* Toggle: ★ dorada = destacado. Un título inactivo no se puede destacar. */}
                      <button
                        type="button"
                        aria-pressed={title.featured}
                        aria-label={`Destacar ${title.title}`}
                        onClick={() => handleToggleFeatured(title)}
                        disabled={!title.active || busyId === title._id}
                        className={`rounded px-2 py-1 text-lg leading-none transition disabled:opacity-40 ${
                          title.featured ? "text-gold" : "text-muted hover:text-text"
                        }`}
                      >
                        {title.featured ? "★" : "☆"}
                      </button>
                    </td>
                    <td className="px-3 py-2">
                      {title.active ? (
                        <span className="text-success">Activo</span>
                      ) : (
                        <span className="flex flex-col items-start gap-0.5">
                          <span className="rounded bg-amber-500/15 px-2 py-0.5 text-xs font-semibold text-amber-300">
                            Inactivo
                          </span>
                          {title.deletedAt && (
                            <span className="text-xs text-muted">
                              desde {formatDateTime(title.deletedAt)}
                            </span>
                          )}
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2">
                      {title.active ? (
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => openForm(title)}
                            aria-label={`Editar ${title.title}`}
                            className={`${actionClass} border-border hover:bg-surface-2`}
                          >
                            Editar
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              clearMessages();
                              setDeleting({ title, mode: "soft" });
                            }}
                            aria-label={`Dar de baja ${title.title}`}
                            className={`${actionClass} border-amber-500/60 text-amber-300 hover:bg-amber-500/10`}
                          >
                            Dar de baja
                          </button>
                        </div>
                      ) : (
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => handleRestore(title)}
                            disabled={busyId === title._id}
                            aria-label={`Restaurar ${title.title}`}
                            className={`${actionClass} border-success/60 text-green-300 hover:bg-success/10`}
                          >
                            {busyId === title._id ? "Restaurando..." : "Restaurar"}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              clearMessages();
                              setDeleting({ title, mode: "permanent" });
                            }}
                            aria-label={`Eliminar definitivamente ${title.title}`}
                            className={`${actionClass} border-danger/60 text-red-400 hover:bg-danger/10`}
                          >
                            Eliminar definitivamente
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination
            page={data.meta.page}
            totalPages={data.meta.totalPages}
            onChange={(page) => setFilters({ page })}
          />
        </>
      )}

      {/* Crear / editar: el formulario vive en un modal. "Cancelar" o Escape cierran sin guardar. */}
      {editing && (
        <Modal
          title={editing === "new" ? "Nuevo título" : `Editando "${editing.title}"`}
          onClose={() => setEditing(null)}
          size="lg"
        >
          <TitleForm
            title={editing === "new" ? null : editing}
            onSave={handleSave}
            onCancel={() => setEditing(null)}
          />
        </Modal>
      )}

      {deleting && (
        <TitleDeleteDialog
          mode={deleting.mode}
          title={deleting.title}
          busy={deleting.mode === "soft" ? isSoftDeleting : isPermanentDeleting}
          onConfirm={() => handleDelete(deleting)}
          onCancel={() => setDeleting(null)}
        />
      )}

      {importing && <TmdbImportDialog onClose={() => setImporting(false)} />}
    </section>
  );
};
