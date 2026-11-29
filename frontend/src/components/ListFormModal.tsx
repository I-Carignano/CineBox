// Modal para crear una lista ("Nueva lista" del perfil) o editar la propia (detalle de la lista, o el lápiz de su
// card en /listas): nombre, descripción y visibilidad, con React Hook Form + Zod. Al crear, lleva a la lista nueva;
// al editar, se cierra (updateList invalida "Lists": se refrescan el detalle, /listas y Mis listas).
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch } from "react-hook-form";
import { useNavigate } from "react-router";
import { useToast } from "../hooks/useToast";
import { getErrorMessage } from "../lib/api";
import { LIST_DESCRIPTION_MAX, LIST_NAME_MAX, listPath } from "../lib/lists";
import {
  emptyList,
  listFormSchema,
  toListFormValues,
  toListPayload,
  type ListFormValues,
} from "../schemas/list.schema";
import { useCreateListMutation, useUpdateListMutation } from "../store/api";
import type { ListDetail, ListSummary } from "../types/list";
import { FormField } from "./FormField";
import { Modal } from "./Modal";
import { TextAreaField } from "./TextAreaField";
import { VisibilityField } from "./VisibilityField";
import { Button } from "./ui/Button";

interface ListFormModalProps {
  // Sin lista = crear una nueva.
  list?: ListDetail | ListSummary;
  onClose: () => void;
}

export const ListFormModal = ({ list, onClose }: ListFormModalProps) => {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [createList] = useCreateListMutation();
  const [updateList] = useUpdateListMutation();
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
  // useWatch (no watch): se suscribe solo a la descripción y es compatible con el React Compiler.
  const description = useWatch({ control, name: "description" });

  const onSubmit = async (values: ListFormValues) => {
    try {
      if (list) {
        await updateList({ id: list._id, data: toListPayload(values) }).unwrap();
        showToast("Guardaste los cambios de la lista.");
        onClose();
      } else {
        const created = await createList(toListPayload(values)).unwrap();
        showToast(`Creaste la lista "${created.name}".`);
        onClose();
        navigate(listPath(created._id));
      }
    } catch (err) {
      setError("root.server", { message: getErrorMessage(err) });
    }
  };

  return (
    <Modal
      title={list ? "Editar lista" : "Nueva lista"}
      onClose={onClose}
      dismissible={!isSubmitting}
    >
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-4">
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
        <VisibilityField error={errors.visibility?.message} {...register("visibility")} />
        {errors.root?.server && (
          <p role="alert" className="text-sm text-danger">
            {errors.root.server.message}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>
            Cancelar
          </Button>
          <Button type="submit" loading={isSubmitting}>
            {isSubmitting ? "Guardando..." : list ? "Guardar cambios" : "Crear lista"}
          </Button>
        </div>
      </form>
    </Modal>
  );
};
