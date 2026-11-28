// Modal "Agregar a lista" del detalle de un título: las listas propias (GET /listas/mias?contiene=<titleId>)
// con un check en las que ya lo tienen. Tocar una fila agrega o saca el título (toast con el resultado). Abajo,
// "+ Nueva lista": nombre y visibilidad, y la crea con el título adentro (RHF + Zod).
import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Link } from "react-router";
import { useToast } from "../hooks/useToast";
import { getErrorMessage } from "../lib/api";
import { itemsLabel, LIST_NAME_MAX } from "../lib/lists";
import { quickListSchema, type QuickListValues } from "../schemas/list.schema";
import {
  useAddListItemMutation,
  useCreateListMutation,
  useGetMyListsQuery,
  useRemoveListItemMutation,
} from "../store/api";
import type { ListSummary } from "../types/list";
import { FormField } from "./FormField";
import { Modal } from "./Modal";
import { VisibilityField } from "./VisibilityField";
import { Button } from "./ui/Button";
import { ErrorState } from "./ui/ErrorState";
import { CheckIcon, LockIcon } from "./ui/icons";
import { Skeleton } from "./ui/Skeleton";

const EMPTY_QUICK_LIST: QuickListValues = { name: "", visibility: "public" };

// Alcanza para cualquier uso normal; si alguien tiene más, el resto se ve en su perfil.
const MAX_LISTS = 100;

interface AddToListModalProps {
  titleId: string;
  titleName: string;
  onClose: () => void;
}

const NewListForm = ({
  titleId,
  titleName,
  onDone,
}: {
  titleId: string;
  titleName: string;
  onDone: () => void;
}) => {
  const { showToast } = useToast();
  const [createList] = useCreateListMutation();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(quickListSchema),
    defaultValues: EMPTY_QUICK_LIST,
  });

  const onSubmit = async ({ name, visibility }: QuickListValues) => {
    try {
      const created = await createList({
        name,
        isPublic: visibility === "public",
        items: [{ titleId }],
      }).unwrap();
      showToast(`Creaste "${created.name}" con "${titleName}" adentro.`);
      onDone();
    } catch (err) {
      setError("root.server", { message: getErrorMessage(err) });
    }
  };

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      noValidate
      aria-label="Nueva lista"
      className="flex flex-col gap-3 rounded-xl border border-border bg-surface-2/50 p-3"
    >
      <FormField
        label="Nombre de la lista"
        type="text"
        maxLength={LIST_NAME_MAX}
        placeholder="Ej: Para ver este finde"
        autoFocus
        error={errors.name?.message}
        {...register("name")}
      />
      <VisibilityField error={errors.visibility?.message} {...register("visibility")} />
      {errors.root?.server && (
        <p role="alert" className="text-sm text-danger">
          {errors.root.server.message}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <Button variant="secondary" size="sm" onClick={onDone} disabled={isSubmitting}>
          Cancelar
        </Button>
        <Button type="submit" size="sm" loading={isSubmitting}>
          {isSubmitting ? "Creando..." : "Crear y agregar"}
        </Button>
      </div>
    </form>
  );
};

export const AddToListModal = ({ titleId, titleName, onClose }: AddToListModalProps) => {
  const { showToast } = useToast();
  // refetchOnMountOrArgChange: son datos de quien está logueado y el check cambia desde otras pantallas.
  const { data, isLoading, isFetching, error, refetch } = useGetMyListsQuery(
    { page: 1, limit: MAX_LISTS, contiene: titleId },
    { refetchOnMountOrArgChange: true },
  );
  const [addItem] = useAddListItemMutation();
  const [removeItem] = useRemoveListItemMutation();
  // La lista que se está guardando (una a la vez: el check sale del servidor después de cada cambio).
  const [busyId, setBusyId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const toggle = async (list: ListSummary) => {
    setBusyId(list._id);
    try {
      if (list.contains) {
        await removeItem({ id: list._id, titleId }).unwrap();
        showToast(`Sacaste "${titleName}" de "${list.name}".`);
      } else {
        await addItem({ id: list._id, titleId }).unwrap();
        showToast(`Agregaste "${titleName}" a "${list.name}".`);
      }
    } catch (err) {
      showToast(`No se pudo guardar: ${getErrorMessage(err)}`, "error");
    } finally {
      setBusyId(null);
    }
  };

  const lists = data?.data ?? [];

  const renderLists = () => {
    if (isLoading) {
      return (
        <div className="flex flex-col gap-2">
          <p role="status" className="sr-only">
            Cargando tus listas...
          </p>
          {Array.from({ length: 3 }, (_, index) => (
            <Skeleton key={index} className="h-14 w-full rounded-[10px]" />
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
    if (lists.length === 0) {
      return (
        <p className="rounded-xl border border-dashed border-border p-4 text-center text-sm text-muted">
          Todavía no tenés listas. Creá la primera acá abajo.
        </p>
      );
    }
    return (
      <ul aria-label="Tus listas" className="flex max-h-72 flex-col gap-2 overflow-y-auto">
        {lists.map((list) => {
          const busy = busyId === list._id;
          return (
            <li key={list._id}>
              <button
                type="button"
                role="checkbox"
                aria-checked={!!list.contains}
                aria-busy={busy || undefined}
                disabled={busyId !== null}
                onClick={() => toggle(list)}
                className={`flex w-full items-center gap-3 rounded-[10px] border px-3 py-2 text-left transition disabled:cursor-wait ${
                  list.contains
                    ? "border-gold bg-gold-soft"
                    : "border-border bg-surface-2 hover:border-gold"
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`flex size-6 shrink-0 items-center justify-center rounded border ${
                    list.contains ? "border-gold bg-gold text-on-gold" : "border-border"
                  }`}
                >
                  {busy ? (
                    <span className="size-3.5 animate-spin rounded-full border-2 border-current border-r-transparent" />
                  ) : (
                    list.contains && <CheckIcon className="size-4" />
                  )}
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="flex items-center gap-1.5 font-medium">
                    <span className="truncate">{list.name}</span>
                    {!list.isPublic && <LockIcon className="size-3.5 shrink-0 text-muted" />}
                    {!list.isPublic && <span className="sr-only">(privada)</span>}
                  </span>
                  <span className="text-xs text-muted">
                    {itemsLabel(list.itemsCount)}
                    {!list.active && " · oculta por un moderador"}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    );
  };

  return (
    <Modal title="Agregar a lista" onClose={onClose}>
      <div className="flex flex-col gap-4">
        <p className="text-sm text-muted">
          Marcá las listas donde querés tener <span className="text-text">"{titleName}"</span>.
        </p>
        {renderLists()}
        {data && data.meta.total > MAX_LISTS && (
          <p className="text-xs text-muted">
            Se muestran tus {MAX_LISTS} listas más recientes. Las demás están en{" "}
            <Link to="/perfil?actividad=listas" className="text-gold underline">
              tu perfil
            </Link>
            .
          </p>
        )}
        {creating ? (
          <NewListForm titleId={titleId} titleName={titleName} onDone={() => setCreating(false)} />
        ) : (
          <Button variant="secondary" onClick={() => setCreating(true)} className="self-start">
            + Nueva lista
          </Button>
        )}
        <div className="flex justify-end">
          <Button onClick={onClose}>Listo</Button>
        </div>
      </div>
    </Modal>
  );
};
