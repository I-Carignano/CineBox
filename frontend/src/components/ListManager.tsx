// ABM de listas del panel de admin (/admin/listas, F5, DF35, DF60). La ruta ya exige admin/superadmin y el backend
// responde 403 a un user. Pestañas Activas / Ocultas / Todas y búsqueda por nombre (?estado=&q=&page= en la URL).
// Alta y modificación (consigna §4.4 y §6.5): "+ Nueva lista" (a nombre del admin, DF59) y "Editar" (AdminListFormModal:
// nombre, descripción, visibilidad y títulos). Se edita la propia y cualquier PÚBLICA ajena; lo privado es del usuario
// (DF35): en una privada ajena "Editar" está deshabilitado y no hay ninguna acción.
//   Pública ajena activa:  Editar · Ocultar (baja lógica, modal ámbar: deja de verse en /listas y se puede restaurar).
//   Pública ajena oculta:  Editar · Restaurar · Eliminar definitivamente (baja física, modal rojo; admin y superadmin).
//   Privada ajena:         llega con lo mínimo (nombre, dueño, cantidad, estado), sin link; "Editar" deshabilitado.
//   Propia del admin:      Editar · Eliminar definitivamente (el dueño siempre borra para siempre); Restaurar si la ocultaron.
import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { useToast } from "../hooks/useToast";
import { getErrorMessage } from "../lib/api";
import { useSession } from "../lib/auth-client";
import { formatDateTime } from "../lib/format";
import { hasFullData, itemsLabel, LIST_NAME_MAX, listPath } from "../lib/lists";
import { TITLE_STATUSES, type TitleStatus } from "../lib/titles";
import {
  useDeleteListMutation,
  useGetModerationListsQuery,
  useRestoreListMutation,
} from "../store/api";
import type { ListSummary } from "../types/list";
import { AdminListFormModal } from "./AdminListFormModal";
import { ConfirmDialog } from "./ConfirmDialog";
import { ListOwnerTag } from "./ListCard";
import { Pagination } from "./Pagination";
import { Button } from "./ui/Button";
import { LockIcon } from "./ui/icons";
import { Skeleton } from "./ui/Skeleton";

const PAGE_SIZE = 20;
const DEBOUNCE_MS = 300;

const TABS: { value: TitleStatus; label: string }[] = [
  { value: "activas", label: "Activas" },
  { value: "inactivas", label: "Ocultas" },
  { value: "todas", label: "Todas" },
];

const tabClass = (active: boolean) =>
  `rounded-t px-4 py-2 text-sm font-medium transition ${
    active ? "border-b-2 border-gold text-gold" : "text-muted hover:bg-surface-2 hover:text-text"
  }`;

const actionClass = "rounded border px-2 py-1 whitespace-nowrap disabled:opacity-50";

type Moderation = { list: ListSummary; mode: "hide" | "permanent" };

export const ListManager = () => {
  const { data: session } = useSession();
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  // Filtros en la URL (saneados): ?estado=inactivas&q=terror&page=2
  const status = TITLE_STATUSES.find((value) => value === searchParams.get("estado")) ?? "activas";
  const search = (searchParams.get("q") ?? "").trim();
  const pageParam = Number(searchParams.get("page"));
  const page = Number.isInteger(pageParam) && pageParam >= 1 ? pageParam : 1;

  // Cualquier cambio de filtro vuelve a la página 1; solo cambiar la página la conserva.
  const setFilters = (
    changes: { estado?: TitleStatus; q?: string; page?: number },
    replace = false,
  ) => {
    const next = { estado: status, q: search, page: 1, ...changes };
    const params = new URLSearchParams();
    if (next.estado !== "activas") params.set("estado", next.estado);
    if (next.q) params.set("q", next.q);
    if (next.page > 1) params.set("page", String(next.page));
    setSearchParams(params, { replace });
  };

  // Búsqueda con debounce (mismo patrón que /buscar).
  const [text, setText] = useState(search);
  useEffect(() => {
    const timer = setTimeout(() => {
      const q = text.trim();
      if (q !== search) setFilters({ q }, true);
    }, DEBOUNCE_MS);
    return () => clearTimeout(timer);
    // Solo depende del texto: setFilters es nuevo en cada render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);
  useEffect(() => {
    setText(search);
  }, [search]);

  // estado va SIEMPRE, también en "Activas": sin estado, GET /listas es la vista pública (solo públicas, DF34).
  // Con estado y quien pide es admin, el backend devuelve también las privadas (las ajenas, con lo mínimo).
  const { data, isLoading, isFetching, error, refetch } = useGetModerationListsQuery({
    page,
    limit: PAGE_SIZE,
    search: search || undefined,
    estado: status,
  });

  const [deleteList, { isLoading: isDeleting }] = useDeleteListMutation();
  const [restoreList] = useRestoreListMutation();
  const [moderating, setModerating] = useState<Moderation | null>(null);
  const [restoringId, setRestoringId] = useState<string | null>(null);
  // Formulario de alta ("new") o edición (la lista); null = cerrado.
  const [editing, setEditing] = useState<ListSummary | "new" | null>(null);

  // Si se sacó lo último de la última página, volver a la última que tenga datos.
  useEffect(() => {
    if (data && data.data.length === 0 && data.meta.total > 0 && page > 1) {
      setFilters({ page: data.meta.totalPages });
    }
    // Solo reacciona a datos nuevos (setFilters es nuevo en cada render).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  const handleModerate = async () => {
    if (!moderating) return;
    const { list, mode } = moderating;
    try {
      await deleteList({ id: list._id, permanente: mode === "permanent" }).unwrap();
      showToast(
        mode === "hide"
          ? `Ocultaste la lista "${list.name}". La podés restaurar desde Ocultas.`
          : `Eliminaste definitivamente la lista "${list.name}".`,
      );
    } catch (err) {
      showToast(
        `No se pudo ${mode === "hide" ? "ocultar" : "eliminar"} la lista: ${getErrorMessage(err)}`,
        "error",
      );
    } finally {
      setModerating(null);
    }
  };

  const handleRestore = async (list: ListSummary) => {
    setRestoringId(list._id);
    try {
      await restoreList(list._id).unwrap();
      showToast(`Restauraste "${list.name}": vuelve a verse${list.isPublic ? " en /listas" : ""}.`);
    } catch (err) {
      showToast(`No se pudo restaurar la lista: ${getErrorMessage(err)}`, "error");
    } finally {
      setRestoringId(null);
    }
  };

  const lists = data?.data ?? [];
  const emptyMessage = search
    ? `No hay listas que se llamen "${search}" en esta pestaña.`
    : status === "inactivas"
      ? "No hay listas ocultas."
      : "Todavía no hay listas.";

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-2xl font-semibold">Administrar listas</h2>
        <Button onClick={() => setEditing("new")}>+ Nueva lista</Button>
      </div>

      <div
        role="tablist"
        aria-label="Estado de las listas"
        className="flex gap-1 border-b border-border"
      >
        {TABS.map((tab) => (
          <button
            key={tab.value}
            type="button"
            role="tab"
            aria-selected={status === tab.value}
            onClick={() => setFilters({ estado: tab.value })}
            className={tabClass(status === tab.value)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {status === "inactivas" && (
        <p className="text-sm text-muted">
          Listas ocultas por moderación: no se ven en /listas ni en su link (su dueño sí la sigue
          viendo). Podés restaurarlas o eliminarlas definitivamente.
        </p>
      )}
      <p className="text-sm text-muted">
        Las listas privadas son de su dueño: acá solo ves el nombre, el dueño y la cantidad, y no se
        editan ni se moderan. Las públicas las podés editar, ocultar y eliminar.
      </p>

      <form
        role="search"
        aria-label="Buscar listas"
        onSubmit={(event) => event.preventDefault()}
        className="flex flex-col gap-1 rounded-xl border border-border bg-surface p-4 text-sm"
      >
        <label htmlFor="admin-list-search">Buscar por nombre</label>
        <input
          id="admin-list-search"
          type="search"
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder="Ej: terror, para ver..."
          maxLength={LIST_NAME_MAX}
          autoComplete="off"
          className="rounded border border-border bg-surface px-3 py-2"
        />
      </form>

      {error && (
        <div
          role="alert"
          className="rounded border border-danger/40 bg-danger/10 p-3 text-sm text-red-300"
        >
          No se pudieron cargar las listas: {getErrorMessage(error)}{" "}
          <button type="button" onClick={refetch} className="font-medium underline">
            Reintentar
          </button>
        </div>
      )}

      {isLoading && (
        <div className="flex flex-col gap-2">
          <p role="status" className="sr-only">
            Cargando listas...
          </p>
          {Array.from({ length: 6 }, (_, index) => (
            <Skeleton key={index} className="h-12 w-full" />
          ))}
        </div>
      )}

      {data && lists.length === 0 && (
        <div className="rounded-xl border border-dashed border-border bg-surface p-8 text-center">
          <p className="text-muted">{emptyMessage}</p>
          {search && (
            <button type="button" onClick={() => setText("")} className="mt-2 text-gold underline">
              Ver todas las listas
            </button>
          )}
        </div>
      )}

      {data && lists.length > 0 && (
        <>
          <p role="status" className="text-sm text-muted">
            {data.meta.total} {data.meta.total === 1 ? "lista" : "listas"}
          </p>
          <div
            className={`overflow-x-auto rounded-xl border border-border bg-surface shadow-sm transition-opacity ${isFetching ? "opacity-50" : ""}`}
          >
            <table className="w-full min-w-3xl text-left text-sm">
              <caption className="sr-only">
                Listas ({TABS.find((tab) => tab.value === status)?.label})
              </caption>
              <thead className="bg-surface-2 text-muted">
                <tr>
                  {["Nombre", "Dueño", "Visibilidad", "Títulos", "Estado", "Acciones"].map(
                    (label) => (
                      <th key={label} scope="col" className="px-3 py-2 font-medium">
                        {label}
                      </th>
                    ),
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {lists.map((list) => {
                  const own = list.owner.id === session?.user.id;
                  const full = hasFullData(list);
                  return (
                    <tr
                      key={list._id}
                      className={list.active ? "align-top" : "bg-amber-500/5 align-top"}
                    >
                      <td className="px-3 py-2 font-medium">
                        {/* Una privada ajena no tiene link: su detalle es 404 también para el admin. */}
                        {!full ? (
                          <span className="break-words">{list.name}</span>
                        ) : (
                          <Link to={listPath(list._id)} className="break-words hover:underline">
                            {list.name}
                          </Link>
                        )}
                      </td>
                      <td className="px-3 py-2">
                        <span className="flex items-center gap-1">
                          <ListOwnerTag owner={list.owner} />
                          {own && <span className="text-xs text-gold">(vos)</span>}
                        </span>
                      </td>
                      <td className="px-3 py-2">
                        {list.isPublic ? (
                          "Pública"
                        ) : (
                          <span className="inline-flex items-center gap-1">
                            <LockIcon className="size-3.5" /> Privada
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap">{itemsLabel(list.itemsCount)}</td>
                      <td className="px-3 py-2">
                        {list.active ? (
                          <span className="text-success">Visible</span>
                        ) : (
                          <span className="flex flex-col items-start gap-0.5">
                            <span className="rounded bg-amber-500/15 px-2 py-0.5 text-xs font-semibold text-amber-300">
                              Oculta
                            </span>
                            {full && list.deletedAt && (
                              <span className="text-xs text-muted">
                                desde {formatDateTime(list.deletedAt)}
                              </span>
                            )}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2">
                        {!full ? (
                          <div className="flex flex-col items-start gap-1">
                            {/* El span lleva el tooltip: un botón deshabilitado no siempre muestra el suyo. */}
                            <span title="Las listas privadas solo las edita su dueño">
                              <button
                                type="button"
                                disabled
                                aria-label={`Editar la lista "${list.name}" (no disponible: las listas privadas solo las edita su dueño)`}
                                className={`${actionClass} border-border text-muted`}
                              >
                                Editar
                              </button>
                            </span>
                            <span className="inline-flex items-center gap-1 text-xs whitespace-nowrap text-muted">
                              <LockIcon className="size-3.5" /> Privada · solo el dueño
                            </span>
                          </div>
                        ) : (
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => setEditing(list)}
                              aria-label={`Editar la lista "${list.name}"`}
                              className={`${actionClass} border-border text-text hover:bg-surface-2`}
                            >
                              Editar
                            </button>
                            {list.active && !own && (
                              <button
                                type="button"
                                onClick={() => setModerating({ list, mode: "hide" })}
                                aria-label={`Ocultar la lista "${list.name}"`}
                                className={`${actionClass} border-amber-500/60 text-amber-300 hover:bg-amber-500/10`}
                              >
                                Ocultar
                              </button>
                            )}
                            {!list.active && (
                              <button
                                type="button"
                                onClick={() => handleRestore(list)}
                                disabled={restoringId === list._id}
                                aria-label={`Restaurar la lista "${list.name}"`}
                                className={`${actionClass} border-success/60 text-green-300 hover:bg-success/10`}
                              >
                                {restoringId === list._id ? "Restaurando..." : "Restaurar"}
                              </button>
                            )}
                            {(!list.active || own) && (
                              <button
                                type="button"
                                onClick={() => setModerating({ list, mode: "permanent" })}
                                aria-label={`Eliminar definitivamente la lista "${list.name}"`}
                                className={`${actionClass} border-danger/60 text-red-400 hover:bg-danger/10`}
                              >
                                Eliminar definitivamente
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <Pagination
            page={data.meta.page}
            totalPages={data.meta.totalPages}
            onChange={(next) => setFilters({ page: next })}
          />
        </>
      )}

      {editing && (
        <AdminListFormModal
          list={editing === "new" ? undefined : editing}
          isOwn={editing === "new" || editing.owner.id === session?.user.id}
          onClose={() => setEditing(null)}
        />
      )}

      {moderating && (
        <ConfirmDialog
          title={moderating.mode === "hide" ? "Ocultar lista" : "Eliminar lista definitivamente"}
          message={
            moderating.mode === "hide"
              ? "La lista deja de verse en /listas y en su link. Su dueño la sigue viendo y la podés restaurar desde Ocultas."
              : "Se borra para siempre la lista con sus títulos y notas (los títulos siguen en el catálogo). No se puede deshacer."
          }
          summary={[
            { label: "Lista", value: moderating.list.name },
            {
              label: "Dueño",
              value: moderating.list.owner.username
                ? `@${moderating.list.owner.username}`
                : (moderating.list.owner.name ?? "Usuario eliminado"),
            },
            { label: "Títulos", value: itemsLabel(moderating.list.itemsCount) },
          ]}
          confirmLabel={moderating.mode === "hide" ? "Ocultar" : "Eliminar definitivamente"}
          busyLabel={moderating.mode === "hide" ? "Ocultando..." : "Eliminando..."}
          warning={moderating.mode === "hide"}
          danger={moderating.mode === "permanent"}
          busy={isDeleting}
          onConfirm={handleModerate}
          onCancel={() => setModerating(null)}
        />
      )}
    </section>
  );
};
