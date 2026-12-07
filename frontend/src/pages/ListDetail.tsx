// Page: ruta pública "/listas/:id" (F5). Cabecera con nombre, descripción, dueño, visibilidad y cantidad, y los
// títulos en orden con su nota. Compartir para todos. Si es del usuario logueado: editar (modal RHF + Zod),
// quitar títulos, reordenar con flechas arriba / abajo y borrar la lista (modal rojo, baja física).
// Una privada ajena, una oculta por un moderador (salvo para su dueño) o un id que no existe: 404 de la app
// (el backend responde 404 sin revelar si existe).
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { ListFormModal } from "../components/ListFormModal";
import { TitlePicker } from "../components/TitlePicker";
import { ListOwnerTag } from "../components/ListCard";
import { Button } from "../components/ui/Button";
import { Card } from "../components/ui/Card";
import { EmptyState } from "../components/ui/EmptyState";
import { ErrorState } from "../components/ui/ErrorState";
import {
  ArrowDownIcon,
  ArrowUpIcon,
  ListIcon,
  LockIcon,
  ShareIcon,
  UsersIcon,
} from "../components/ui/icons";
import { Poster } from "../components/ui/Poster";
import { Skeleton } from "../components/ui/Skeleton";
import { useAddTitlesToList } from "../hooks/useAddTitlesToList";
import { useGoBack } from "../hooks/useGoBack";
import { useShare } from "../hooks/useShare";
import { useToast } from "../hooks/useToast";
import { getErrorMessage, getErrorStatus } from "../lib/api";
import { useSession } from "../lib/auth-client";
import { formatDate, formatYear } from "../lib/format";
import { itemsLabel } from "../lib/lists";
import { TYPE_LABELS } from "../lib/titles";
import type { Title } from "../types/title";
import {
  useDeleteListMutation,
  useGetListByIdQuery,
  useRemoveListItemMutation,
  useReorderListItemsMutation,
} from "../store/api";
import type { ListDetail as ListDetailData, ListItem } from "../types/list";
import { NotFound } from "./NotFound";

const ListDetailSkeleton = () => (
  <div className="flex flex-col gap-4">
    <p role="status" className="sr-only">
      Cargando la lista...
    </p>
    <Skeleton className="h-40 w-full rounded-xl" />
    {Array.from({ length: 4 }, (_, index) => (
      <Skeleton key={index} className="h-24 w-full rounded-xl" />
    ))}
  </div>
);

const iconButtonClass =
  "flex size-9 items-center justify-center rounded-lg border border-border bg-surface-2 text-text transition hover:border-gold hover:text-gold disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-border disabled:hover:text-text";

interface ItemRowProps {
  item: ListItem;
  position: number;
  total: number;
  owner: boolean;
  busy: boolean;
  onMove: (direction: -1 | 1) => void;
  onRemove: () => void;
}

const ItemRow = ({ item, position, total, owner, busy, onMove, onRemove }: ItemRowProps) => {
  const { title } = item;
  const details = [title.releaseDate && formatYear(title.releaseDate), TYPE_LABELS[title.type]]
    .filter(Boolean)
    .join(" · ");
  return (
    <li className="flex gap-3 rounded-xl border border-border bg-surface p-3 shadow-sm">
      <span
        aria-hidden="true"
        className="w-6 shrink-0 pt-1 text-center font-display text-lg font-semibold text-gold"
      >
        {position}
      </span>
      <Link
        to={`/titulos/${title._id}`}
        className="w-14 shrink-0 sm:w-16"
        tabIndex={-1}
        aria-hidden="true"
      >
        <Poster
          title={title.title}
          src={title.posterUrl ?? undefined}
          placeholder={TYPE_LABELS[title.type]}
          className="w-full"
        />
      </Link>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <Link to={`/titulos/${title._id}`} className="font-semibold hover:text-gold">
          <span className="sr-only">{position}. </span>
          {title.title}
        </Link>
        {details && <span className="text-xs text-muted">{details}</span>}
        {item.note && (
          <p className="border-l-2 border-gold/60 pl-2 text-sm break-words text-text/90 italic">
            {item.note}
          </p>
        )}
      </div>
      {owner && (
        <div className="flex shrink-0 flex-col gap-1.5 sm:flex-row sm:items-start">
          <button
            type="button"
            onClick={() => onMove(-1)}
            disabled={busy || position === 1}
            aria-label={`Subir "${title.title}"`}
            className={iconButtonClass}
          >
            <ArrowUpIcon className="size-4" />
          </button>
          <button
            type="button"
            onClick={() => onMove(1)}
            disabled={busy || position === total}
            aria-label={`Bajar "${title.title}"`}
            className={iconButtonClass}
          >
            <ArrowDownIcon className="size-4" />
          </button>
          <button
            type="button"
            onClick={onRemove}
            disabled={busy}
            aria-label={`Quitar "${title.title}" de la lista`}
            className="rounded-lg border border-danger/60 px-2 py-1.5 text-xs text-red-400 transition hover:bg-danger/10 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Quitar
          </button>
        </div>
      )}
    </li>
  );
};

const VisibilityBadge = ({ isPublic }: { isPublic: boolean }) =>
  isPublic ? (
    <span className="inline-flex items-center gap-1 rounded-full bg-surface-2 px-2.5 py-0.5 text-xs text-muted">
      <UsersIcon className="size-3.5" /> Pública
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 rounded-full bg-surface-2 px-2.5 py-0.5 text-xs text-muted">
      <LockIcon className="size-3.5" /> Privada
    </span>
  );

const ListContent = ({ list, owner }: { list: ListDetailData; owner: boolean }) => {
  const navigate = useNavigate();
  // "Volver": a donde se estaba (listas, perfil...); si se entró directo, a /listas.
  const goBack = useGoBack("/listas");
  const { showToast } = useToast();
  const share = useShare();
  const [reorderItems] = useReorderListItemsMutation();
  const [removeItem] = useRemoveListItemMutation();
  const [deleteList, { isLoading: deleting }] = useDeleteListMutation();
  const [editing, setEditing] = useState(false);
  // El selector de títulos con pósters (DF62): "+ Agregar títulos".
  const [picking, setPicking] = useState(false);
  const addTitles = useAddTitlesToList();
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  // Un cambio de títulos a la vez: el orden siempre sale del servidor.
  const [busy, setBusy] = useState(false);

  const move = async (index: number, direction: -1 | 1) => {
    const ids = list.items.map((item) => item.titleId);
    const target = index + direction;
    [ids[index], ids[target]] = [ids[target], ids[index]];
    setBusy(true);
    try {
      await reorderItems({ id: list._id, titleIds: ids }).unwrap();
    } catch (err) {
      showToast(`No se pudo reordenar: ${getErrorMessage(err)}`, "error");
    } finally {
      setBusy(false);
    }
  };

  const remove = async (item: ListItem) => {
    setBusy(true);
    try {
      await removeItem({ id: list._id, titleId: item.titleId }).unwrap();
      showToast(`Sacaste "${item.title.title}" de la lista.`);
    } catch (err) {
      showToast(`No se pudo quitar: ${getErrorMessage(err)}`, "error");
    } finally {
      setBusy(false);
    }
  };

  // Lo marcado en el selector, todo junto: se agregan de a uno, en orden, y se avisa cuántos entraron y cuáles no.
  const addMany = async (titles: Title[]) => {
    setBusy(true);
    try {
      await addTitles(list._id, titles);
    } finally {
      setBusy(false);
      setPicking(false);
    }
  };

  const handleDelete = async () => {
    try {
      await deleteList({ id: list._id }).unwrap();
      showToast(`Borraste la lista "${list.name}".`);
      navigate("/perfil?actividad=listas", { replace: true });
    } catch (err) {
      showToast(`No se pudo borrar la lista: ${getErrorMessage(err)}`, "error");
      setConfirmingDelete(false);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <button
        type="button"
        onClick={goBack}
        className="self-start text-sm text-muted hover:text-gold"
      >
        ← Volver
      </button>

      {!list.active && (
        <p
          role="note"
          className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-200"
        >
          Un moderador ocultó esta lista: no aparece en lo público.{" "}
          {owner ? "Vos la seguís viendo y la podés borrar." : "Se puede restaurar desde el panel."}
        </p>
      )}

      <Card className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold break-words sm:text-3xl">{list.name}</h1>
            <VisibilityBadge isPublic={list.isPublic} />
          </div>
          {list.description && (
            <p className="max-w-3xl break-words text-text/90">{list.description}</p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted">
          <ListOwnerTag owner={list.owner} size="md" />
          <span>{itemsLabel(list.itemsCount)}</span>
          <span>Actualizada el {formatDate(list.updatedAt)}</span>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" onClick={() => share(`${list.name} en CineBox`)}>
            <ShareIcon className="size-4" /> Compartir
          </Button>
          {owner && (
            <>
              <Button variant="secondary" size="sm" onClick={() => setEditing(true)}>
                Editar
              </Button>
              <Button variant="danger" size="sm" onClick={() => setConfirmingDelete(true)}>
                Borrar lista
              </Button>
            </>
          )}
        </div>
      </Card>

      {list.items.length === 0 ? (
        <EmptyState
          icon={<ListIcon className="size-6" />}
          title="Esta lista todavía no tiene títulos."
          description={
            owner
              ? 'Tocá "+ Agregar títulos" o entrá a cualquier película o serie y tocá "Agregar a lista".'
              : undefined
          }
          action={
            owner ? (
              <Button size="sm" onClick={() => setPicking(true)}>
                + Agregar títulos
              </Button>
            ) : undefined
          }
        />
      ) : (
        <>
          {owner && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-semibold">Títulos</h2>
              <Button size="sm" disabled={busy} onClick={() => setPicking(true)}>
                + Agregar títulos
              </Button>
            </div>
          )}
          <ol
            aria-label={`Títulos de ${list.name}`}
            className={`flex flex-col gap-3 transition-opacity ${busy ? "opacity-60" : ""}`}
          >
            {list.items.map((item, index) => (
              <ItemRow
                key={item.titleId}
                item={item}
                position={index + 1}
                total={list.items.length}
                owner={owner}
                busy={busy}
                onMove={(direction) => move(index, direction)}
                onRemove={() => remove(item)}
              />
            ))}
          </ol>
        </>
      )}

      {picking && (
        <TitlePicker
          mode="multiple"
          heading="Agregar títulos a la lista"
          disabledIds={list.items.map((item) => item.titleId)}
          disabledLabel="Ya en la lista"
          onConfirm={addMany}
          onClose={() => setPicking(false)}
        />
      )}
      {editing && <ListFormModal list={list} onClose={() => setEditing(false)} />}
      {confirmingDelete && (
        <ConfirmDialog
          title="Borrar lista"
          message="Se borra para siempre la lista con sus títulos y notas. Los títulos siguen en el catálogo. No se puede deshacer."
          summary={[
            { label: "Lista", value: list.name },
            { label: "Títulos", value: itemsLabel(list.itemsCount) },
          ]}
          confirmLabel="Borrar lista"
          busyLabel="Borrando..."
          danger
          busy={deleting}
          onConfirm={handleDelete}
          onCancel={() => setConfirmingDelete(false)}
        />
      )}
    </div>
  );
};

export const ListDetail = () => {
  const { id = "" } = useParams();
  const { data: session } = useSession();
  // refetchOnMountOrArgChange: lo que se ve depende de quién está logueado (una privada es 404 para otros).
  const {
    data: list,
    isLoading,
    isFetching,
    error,
    refetch,
  } = useGetListByIdQuery(id, {
    refetchOnMountOrArgChange: true,
  });

  if (isLoading) return <ListDetailSkeleton />;
  if (error) {
    const status = getErrorStatus(error);
    if (status === 404 || status === 400) return <NotFound />;
    return (
      <ErrorState
        title="No se pudo cargar la lista"
        message={getErrorMessage(error)}
        onRetry={refetch}
        retrying={isFetching}
      />
    );
  }
  if (!list) return null;

  return <ListContent list={list} owner={session?.user.id === list.ownerId} />;
};
