// Alta y edición de una lista desde el panel de admin (DF60, consigna §4.4 y §6.5), con sus títulos.
//   - Nueva: nombre, descripción, visibilidad y títulos → POST /listas, a nombre del admin (DF59). Los títulos se
//     eligen en el selector con pósters (DF62), se arman en memoria (con una nota opcional cada uno) y viajan en el
//     mismo POST.
//   - Editar: PATCH /listas/:id con nombre, descripción y visibilidad; los títulos se agregan (varios de una vez, desde
//     el selector) y se quitan al instante (POST y DELETE /listas/:id/items). Una lista PÚBLICA ajena también se edita (DF59); su visibilidad no, que es de su
//     dueño. Las privadas ajenas no llegan acá (el botón "Editar" está deshabilitado, DF35).
// React Hook Form + Zod (schemas/list.schema.ts, los mismos topes que el backend). Invalida "Lists": el cambio se ve
// en /listas, en el detalle y en "Mis listas".
import { zodResolver } from "@hookform/resolvers/zod";
import { useId, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { useAddTitlesToList } from "../hooks/useAddTitlesToList";
import { useToast } from "../hooks/useToast";
import { getErrorMessage } from "../lib/api";
import { LIST_DESCRIPTION_MAX, LIST_NAME_MAX } from "../lib/lists";
import {
  emptyList,
  listFormSchema,
  toListFormValues,
  toListPayload,
  type ListFormValues,
} from "../schemas/list.schema";
import {
  useCreateListMutation,
  useGetListByIdQuery,
  useRemoveListItemMutation,
  useUpdateListMutation,
} from "../store/api";
import type { ListSummary } from "../types/list";
import type { Title } from "../types/title";
import { FormField } from "./FormField";
import { ListItemsEditor, type EditorItem } from "./ListItemsEditor";
import { Modal } from "./Modal";
import { TextAreaField } from "./TextAreaField";
import { VisibilityField } from "./VisibilityField";
import { Button } from "./ui/Button";
import { FormError } from "./ui/FormError";

interface AdminListFormModalProps {
  // Sin lista = crear una nueva.
  list?: ListSummary;
  // ¿Es del admin que la edita? Solo entonces puede cambiar si es pública o privada.
  isOwn?: boolean;
  onClose: () => void;
}

export const AdminListFormModal = ({ list, isOwn = true, onClose }: AdminListFormModalProps) => {
  const { showToast } = useToast();
  const [createList] = useCreateListMutation();
  const [updateList] = useUpdateListMutation();
  const addTitles = useAddTitlesToList();
  const [removeListItem] = useRemoveListItemMutation();
  // Al editar, los títulos salen del detalle (se refresca solo con cada agregar o quitar).
  const {
    data: detail,
    isLoading: loadingDetail,
    error: detailError,
  } = useGetListByIdQuery(list?._id ?? "", {
    skip: !list,
  });
  // Al crear, se arman en memoria.
  const [staged, setStaged] = useState<EditorItem[]>([]);
  const [itemBusy, setItemBusy] = useState(false);
  const formId = useId();

  const {
    register,
    handleSubmit,
    control,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(listFormSchema),
    defaultValues: list ? toListFormValues(list) : emptyList,
  });
  const description = useWatch({ control, name: "description" });
  const canEditVisibility = !list || isOwn;

  const items: EditorItem[] = list
    ? (detail?.items ?? []).map((item) => ({
        titleId: item.titleId,
        title: item.title.title,
        type: item.title.type,
        posterUrl: item.title.posterUrl,
        note: item.note,
      }))
    : staged;

  const onSubmit = async (values: ListFormValues) => {
    try {
      if (list) {
        await updateList({ id: list._id, data: toListPayload(values, canEditVisibility) }).unwrap();
        showToast("Guardaste los cambios de la lista.");
      } else {
        const created = await createList({
          ...toListPayload(values),
          items: staged.map((item) => ({
            titleId: item.titleId,
            ...(item.note?.trim() ? { note: item.note.trim() } : {}),
          })),
        }).unwrap();
        showToast(`Creaste la lista "${created.name}".`);
      }
      onClose();
    } catch (err) {
      setError("root.server", { message: getErrorMessage(err) });
    }
  };

  // Lo marcado en el selector (todos juntos). Al crear se suma al formulario; al editar se agrega a la lista.
  const handleAddMany = async (titles: Title[]) => {
    if (!list) {
      setStaged((current) => [
        ...current,
        ...titles
          .filter((title) => !current.some((item) => item.titleId === title._id))
          .map((title) => ({
            titleId: title._id,
            title: title.title,
            type: title.type,
            posterUrl: title.posterUrl ?? null,
            note: null,
          })),
      ]);
      return;
    }
    setItemBusy(true);
    try {
      await addTitles(list._id, titles);
    } finally {
      setItemBusy(false);
    }
  };

  const handleNoteChange = (titleId: string, note: string) =>
    setStaged((current) =>
      current.map((item) => (item.titleId === titleId ? { ...item, note: note || null } : item)),
    );

  const handleRemove = async (item: EditorItem) => {
    if (!list) {
      setStaged((current) => current.filter((other) => other.titleId !== item.titleId));
      return;
    }
    setItemBusy(true);
    try {
      await removeListItem({ id: list._id, titleId: item.titleId }).unwrap();
      showToast(`Quitaste "${item.title}" de la lista.`);
    } catch (err) {
      showToast(`No se pudo quitar el título: ${getErrorMessage(err)}`, "error");
    } finally {
      setItemBusy(false);
    }
  };

  return (
    <Modal
      title={list ? `Editando "${list.name}"` : "Nueva lista"}
      onClose={onClose}
      dismissible={!isSubmitting && !itemBusy}
      size="lg"
    >
      <div className="flex flex-col gap-5">
        <form
          id={formId}
          onSubmit={handleSubmit(onSubmit)}
          noValidate
          className="flex flex-col gap-4"
        >
          <FormField
            label="Nombre"
            type="text"
            maxLength={LIST_NAME_MAX}
            placeholder="Ej: Clásicos de terror"
            error={errors.name?.message}
            {...register("name")}
          />
          <TextAreaField
            label={`Descripción (opcional, ${description.length}/${LIST_DESCRIPTION_MAX})`}
            rows={3}
            maxLength={LIST_DESCRIPTION_MAX}
            placeholder="¿De qué se trata la lista?"
            error={errors.description?.message}
            {...register("description")}
          />
          {canEditVisibility ? (
            <VisibilityField error={errors.visibility?.message} {...register("visibility")} />
          ) : (
            <p className="text-sm text-muted">
              La visibilidad de una lista ajena la decide su dueño (ahora es pública).
            </p>
          )}

          {list && (
            <p className="text-xs text-muted">
              Los títulos se agregan y se quitan al instante; el nombre, la descripción y la
              visibilidad se guardan con &ldquo;Guardar cambios&rdquo;.
            </p>
          )}
        </form>

        <div className="border-t border-border pt-4">
          {list && loadingDetail ? (
            <p role="status" className="text-sm text-muted">
              Cargando los títulos...
            </p>
          ) : list && detailError ? (
            <p role="alert" className="text-sm text-danger">
              No se pudieron cargar los títulos: {getErrorMessage(detailError)}
            </p>
          ) : (
            <ListItemsEditor
              items={items}
              busy={itemBusy}
              onAddMany={handleAddMany}
              onRemove={handleRemove}
              onNoteChange={list ? undefined : handleNoteChange}
            />
          )}
        </div>

        <FormError message={errors.root?.server?.message} />

        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting || itemBusy}>
            {list ? "Cerrar" : "Cancelar"}
          </Button>
          <Button type="submit" form={formId} loading={isSubmitting} disabled={itemBusy}>
            {isSubmitting ? "Guardando..." : list ? "Guardar cambios" : "Crear lista"}
          </Button>
        </div>
      </div>
    </Modal>
  );
};
