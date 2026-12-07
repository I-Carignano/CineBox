// ABM de reseñas del panel de admin (/admin/resenas). La ruta ya exige admin/superadmin y el backend responde 403 a un
// user. Pestañas Activas / Ocultas / Todas (?estado= en la URL, como en títulos) y filtro por título: se busca el título
// por nombre (GET /titulos?search=) y se filtra por su id (?titleId=).
// Alta y modificación (DF60, consigna §4.4 y §6.5): "+ Nueva reseña" (a nombre del admin, DF59) y "Editar" en cada fila,
// de cualquier usuario, con el mismo formulario (ReviewFormModal).
//   Fila activa:  Editar · Ocultar (baja lógica, modal ámbar: deja de verse en lo público y se puede restaurar).
//   Fila oculta:  Editar · Restaurar · Eliminar definitivamente (baja física, modal rojo).
// Reseñas PROPIAS del admin: el backend siempre las borra físicamente (el DELETE del dueño es definitivo, aunque
// sea admin), así que no se ofrece "Ocultar": solo "Eliminar definitivamente".
import { skipToken } from "@reduxjs/toolkit/query";
import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { useToast } from "../hooks/useToast";
import { getErrorMessage } from "../lib/api";
import { useSession } from "../lib/auth-client";
import { formatDateTime } from "../lib/format";
import { authorName, isDeletedAuthor, seasonLabel } from "../lib/ratings";
import { TITLE_STATUSES, TYPE_LABELS, type TitleStatus } from "../lib/titles";
import {
  useDeleteRatingMutation,
  useGetReviewsQuery,
  useGetTitleByIdQuery,
  useGetTitlesQuery,
  useLazyGetMyRatingsQuery,
  useRestoreRatingMutation,
} from "../store/api";
import type { RatingView } from "../types/rating";
import { ConfirmDialog } from "./ConfirmDialog";
import { Pagination } from "./Pagination";
import { ReviewFormModal } from "./ReviewFormModal";
import { Avatar } from "./ui/Avatar";
import { Button } from "./ui/Button";
import { Skeleton } from "./ui/Skeleton";
import { Stars } from "./ui/Stars";

const PAGE_SIZE = 20;
const DEBOUNCE_MS = 300;
const EXCERPT_LENGTH = 120;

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

const excerpt = (text = "") =>
  text.length > EXCERPT_LENGTH ? `${text.slice(0, EXCERPT_LENGTH).trimEnd()}…` : text;

type Moderation = { review: RatingView; mode: "hide" | "permanent" };

export const ReviewManager = () => {
  const { data: session } = useSession();
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  // Filtros en la URL (saneados): ?estado=inactivas&titleId=<id>&page=2
  const status = TITLE_STATUSES.find((value) => value === searchParams.get("estado")) ?? "activas";
  const rawTitleId = searchParams.get("titleId") ?? "";
  const titleId = /^[0-9a-fA-F]{24}$/.test(rawTitleId) ? rawTitleId : undefined;
  const pageParam = Number(searchParams.get("page"));
  const page = Number.isInteger(pageParam) && pageParam >= 1 ? pageParam : 1;

  // Cualquier cambio de filtro vuelve a la página 1; solo cambiar la página la conserva.
  const setFilters = (changes: {
    estado?: TitleStatus;
    titleId?: string | null;
    page?: number;
  }) => {
    const next = { estado: status, titleId, page: 1, ...changes };
    const params = new URLSearchParams();
    if (next.estado !== "activas") params.set("estado", next.estado);
    if (next.titleId) params.set("titleId", next.titleId);
    if (next.page > 1) params.set("page", String(next.page));
    setSearchParams(params);
  };

  // El backend respeta ?estado= porque quien pide es admin. "activas" es el default: no hace falta mandarlo.
  const { data, isLoading, isFetching, error, refetch } = useGetReviewsQuery({
    page,
    limit: PAGE_SIZE,
    titleId,
    estado: status === "activas" ? undefined : status,
  });
  // Nombre del título filtrado (sirve también al recargar la página con ?titleId= en la URL).
  const { data: filteredTitle } = useGetTitleByIdQuery(titleId ?? skipToken);

  const [deleteRating, { isLoading: isDeleting }] = useDeleteRatingMutation();
  const [restoreRating] = useRestoreRatingMutation();
  const [moderating, setModerating] = useState<Moderation | null>(null);
  const [restoringId, setRestoringId] = useState<string | null>(null);
  // Formulario de alta ("new") o edición (la reseña); null = cerrado.
  const [editing, setEditing] = useState<RatingView | "new" | null>(null);
  const [fetchMine] = useLazyGetMyRatingsQuery();

  // Búsqueda de títulos con debounce para elegir el filtro.
  const [text, setText] = useState("");
  const [search, setSearch] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setSearch(text.trim()), DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [text]);
  const { data: suggestions, isFetching: searchingTitles } = useGetTitlesQuery(
    search
      ? { search, page: 1, limit: 8, sortBy: "title", sortOrder: "asc", estado: "todas" }
      : skipToken,
  );

  // Si se sacó lo último de la última página, volver a la última que tenga datos.
  useEffect(() => {
    if (data && data.data.length === 0 && data.meta.total > 0 && page > 1) {
      setFilters({ page: data.meta.totalPages });
    }
    // Solo reacciona a datos nuevos (setFilters es nuevo en cada render).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  const pickTitle = (id: string) => {
    setText("");
    setSearch("");
    setFilters({ titleId: id });
  };

  const handleModerate = async () => {
    if (!moderating) return;
    const { review, mode } = moderating;
    const where = review.title ? ` de "${review.title.title}"` : "";
    try {
      await deleteRating({ id: review._id, permanente: mode === "permanent" }).unwrap();
      showToast(
        mode === "hide"
          ? `Ocultaste la reseña${where}. La podés restaurar desde Ocultas.`
          : `Eliminaste definitivamente la reseña${where}.`,
      );
    } catch (err) {
      showToast(
        `No se pudo ${mode === "hide" ? "ocultar" : "eliminar"} la reseña: ${getErrorMessage(err)}`,
        "error",
      );
    } finally {
      setModerating(null);
    }
  };

  // El 409 del alta: abre la reseña propia que ya existe para ese título y temporada.
  const handleEditExisting = async (existingTitleId: string, season: number | null) => {
    try {
      const mine = await fetchMine({ page: 1, limit: 50, titleId: existingTitleId }).unwrap();
      const found = mine.data.find((rating) => rating.season === season);
      if (!found) throw new Error("No se encontró la reseña");
      setEditing(found);
    } catch {
      showToast(
        "No se pudo abrir la reseña existente. Buscala en la lista y tocá Editar.",
        "error",
      );
    }
  };

  const handleRestore = async (review: RatingView) => {
    setRestoringId(review._id);
    try {
      await restoreRating(review._id).unwrap();
      showToast("Restauraste la reseña: vuelve a verse en el detalle del título.");
    } catch (err) {
      showToast(`No se pudo restaurar la reseña: ${getErrorMessage(err)}`, "error");
    } finally {
      setRestoringId(null);
    }
  };

  const reviews = data?.data ?? [];
  const emptyMessage = titleId
    ? "Este título no tiene reseñas en esta pestaña."
    : status === "inactivas"
      ? "No hay reseñas ocultas."
      : "Todavía no hay reseñas.";

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-2xl font-semibold">Administrar reseñas</h2>
        <Button onClick={() => setEditing("new")}>+ Nueva reseña</Button>
      </div>

      <div
        role="tablist"
        aria-label="Estado de las reseñas"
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
          Reseñas ocultas por moderación: no se ven en el detalle del título (su autor sí la sigue
          viendo). Podés restaurarlas o eliminarlas definitivamente.
        </p>
      )}

      <form
        role="search"
        aria-label="Filtrar reseñas por título"
        onSubmit={(event) => event.preventDefault()}
        className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-4"
      >
        <div className="relative flex flex-col gap-1 text-sm text-text">
          <label htmlFor="review-title-search">Buscar por título</label>
          <input
            id="review-title-search"
            type="search"
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder="Ej: Matrix, Breaking Bad..."
            maxLength={100}
            autoComplete="off"
            className="rounded border border-border bg-surface px-3 py-2"
          />
          {search && (
            <ul
              aria-label="Títulos encontrados"
              className="absolute top-full right-0 left-0 z-10 mt-1 max-h-72 overflow-y-auto rounded-xl border border-border bg-surface-2 shadow-xl"
            >
              {searchingTitles && !suggestions ? (
                <li className="px-3 py-2 text-muted">Buscando...</li>
              ) : suggestions && suggestions.data.length > 0 ? (
                suggestions.data.map((title) => (
                  <li key={title._id}>
                    <button
                      type="button"
                      onClick={() => pickTitle(title._id)}
                      className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left hover:bg-surface hover:text-gold"
                    >
                      <span>{title.title}</span>
                      <span className="text-xs text-muted">
                        {TYPE_LABELS[title.type]}
                        {!title.active && " · inactivo"}
                      </span>
                    </button>
                  </li>
                ))
              ) : (
                <li className="px-3 py-2 text-muted">No hay títulos con ese nombre.</li>
              )}
            </ul>
          )}
        </div>
        {titleId && (
          <p className="flex flex-wrap items-center gap-2 text-sm">
            <span className="text-muted">Filtrando por:</span>
            <span className="inline-flex items-center gap-2 rounded-full bg-gold px-3 py-1 font-medium text-on-gold">
              {filteredTitle?.title ?? "Título"}
              <button
                type="button"
                onClick={() => setFilters({ titleId: null })}
                aria-label="Quitar el filtro por título"
                className="font-bold"
              >
                ✕
              </button>
            </span>
          </p>
        )}
      </form>

      {error && (
        <div
          role="alert"
          className="rounded border border-danger/40 bg-danger/10 p-3 text-sm text-red-300"
        >
          No se pudieron cargar las reseñas: {getErrorMessage(error)}{" "}
          <button type="button" onClick={refetch} className="font-medium underline">
            Reintentar
          </button>
        </div>
      )}

      {isLoading && (
        <div className="flex flex-col gap-2">
          <p role="status" className="sr-only">
            Cargando reseñas...
          </p>
          {Array.from({ length: 6 }, (_, index) => (
            <Skeleton key={index} className="h-12 w-full" />
          ))}
        </div>
      )}

      {data && reviews.length === 0 && (
        <div className="rounded-xl border border-dashed border-border bg-surface p-8 text-center">
          <p className="text-muted">{emptyMessage}</p>
          {titleId && (
            <button
              type="button"
              onClick={() => setFilters({ titleId: null })}
              className="mt-2 text-gold underline"
            >
              Ver todas las reseñas
            </button>
          )}
        </div>
      )}

      {data && reviews.length > 0 && (
        <>
          <p role="status" className="text-sm text-muted">
            {data.meta.total} {data.meta.total === 1 ? "reseña" : "reseñas"}
          </p>
          <div
            className={`overflow-x-auto rounded-xl border border-border bg-surface shadow-sm transition-opacity ${isFetching ? "opacity-50" : ""}`}
          >
            <table className="w-full min-w-4xl text-left text-sm">
              <caption className="sr-only">
                Reseñas ({TABS.find((tab) => tab.value === status)?.label})
              </caption>
              <thead className="bg-surface-2 text-muted">
                <tr>
                  {["Título", "Autor", "Puntaje", "Reseña", "Fecha", "Estado", "Acciones"].map(
                    (label) => (
                      <th key={label} scope="col" className="px-3 py-2 font-medium">
                        {label}
                      </th>
                    ),
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {reviews.map((review) => {
                  const own = review.userId === session?.user.id;
                  const subject = review.title?.title ?? "un título eliminado";
                  return (
                    <tr
                      key={review._id}
                      className={review.active ? "align-top" : "bg-amber-500/5 align-top"}
                    >
                      <td className="px-3 py-2 font-medium">
                        {review.title ? (
                          <Link to={`/titulos/${review.title._id}`} className="hover:underline">
                            {review.title.title}
                          </Link>
                        ) : (
                          <span className="text-muted">—</span>
                        )}
                        {review.season !== null && (
                          <span className="block text-xs text-muted">
                            {seasonLabel(review.season)}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2">
                        <span className="flex items-center gap-2">
                          <Avatar
                            name={review.author.name ?? review.author.username}
                            image={review.author.image}
                            size="sm"
                          />
                          <span className="flex flex-col">
                            <span
                              className={isDeletedAuthor(review.author) ? "text-muted italic" : ""}
                            >
                              {authorName(review.author)}
                              {own && <span className="text-xs text-gold"> (vos)</span>}
                            </span>
                            {review.author.name && review.author.username && (
                              <span className="text-xs text-muted">@{review.author.username}</span>
                            )}
                          </span>
                        </span>
                      </td>
                      <td className="px-3 py-2">
                        {review.score !== undefined ? (
                          <Stars value={review.score} size="sm" />
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="max-w-xs px-3 py-2 text-muted">
                        {review.hasSpoilers && (
                          <span className="mr-1 rounded bg-amber-500/15 px-1.5 py-0.5 text-xs font-semibold text-amber-300">
                            Spoiler
                          </span>
                        )}
                        <span className="break-words">{excerpt(review.review)}</span>
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap">
                        {formatDateTime(review.createdAt)}
                      </td>
                      <td className="px-3 py-2">
                        {review.active ? (
                          <span className="text-success">Visible</span>
                        ) : (
                          <span className="flex flex-col items-start gap-0.5">
                            <span className="rounded bg-amber-500/15 px-2 py-0.5 text-xs font-semibold text-amber-300">
                              Oculta
                            </span>
                            {review.deletedAt && (
                              <span className="text-xs text-muted">
                                desde {formatDateTime(review.deletedAt)}
                              </span>
                            )}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2">
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => setEditing(review)}
                            aria-label={`Editar la reseña de ${authorName(review.author)} sobre ${subject}`}
                            className={`${actionClass} border-border text-text hover:bg-surface-2`}
                          >
                            Editar
                          </button>
                          {review.active && !own && (
                            <button
                              type="button"
                              onClick={() => setModerating({ review, mode: "hide" })}
                              aria-label={`Ocultar la reseña de ${authorName(review.author)} sobre ${subject}`}
                              className={`${actionClass} border-amber-500/60 text-amber-300 hover:bg-amber-500/10`}
                            >
                              Ocultar
                            </button>
                          )}
                          {!review.active && (
                            <button
                              type="button"
                              onClick={() => handleRestore(review)}
                              disabled={restoringId === review._id}
                              aria-label={`Restaurar la reseña de ${authorName(review.author)} sobre ${subject}`}
                              className={`${actionClass} border-success/60 text-green-300 hover:bg-success/10`}
                            >
                              {restoringId === review._id ? "Restaurando..." : "Restaurar"}
                            </button>
                          )}
                          {(!review.active || own) && (
                            <button
                              type="button"
                              onClick={() => setModerating({ review, mode: "permanent" })}
                              aria-label={`Eliminar definitivamente la reseña de ${authorName(review.author)} sobre ${subject}`}
                              className={`${actionClass} border-danger/60 text-red-400 hover:bg-danger/10`}
                            >
                              Eliminar definitivamente
                            </button>
                          )}
                        </div>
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
        <ReviewFormModal
          // key: al abrir la existente desde el 409 el formulario arranca de cero con sus datos.
          key={editing === "new" ? "new" : editing._id}
          review={editing === "new" ? undefined : editing}
          onClose={() => setEditing(null)}
          onEditExisting={handleEditExisting}
        />
      )}

      {moderating && (
        <ConfirmDialog
          title={moderating.mode === "hide" ? "Ocultar reseña" : "Eliminar reseña definitivamente"}
          message={
            moderating.mode === "hide"
              ? "La reseña deja de verse en el detalle del título y en el resumen. Su autor la sigue viendo y la podés restaurar desde Ocultas."
              : "Se borra para siempre la calificación completa (puntaje, reseña y marcas). No se puede deshacer."
          }
          summary={[
            { label: "Título", value: moderating.review.title?.title ?? "—" },
            { label: "Autor", value: authorName(moderating.review.author) },
            {
              label: "Reseña",
              value: <span className="line-clamp-3">{moderating.review.review}</span>,
            },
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
