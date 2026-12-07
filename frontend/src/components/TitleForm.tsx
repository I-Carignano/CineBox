// Formulario de alta y edición de títulos (solo lo usa el panel /admin). Se muestra dentro de un Modal.
// Edición con `values` (no defaultValues): al elegir otro título, el formulario se rellena solo.
// El póster y el fondo no son campos del formulario: se suben por archivo con <TitleImages> (F7, DF39).
// Los géneros son chips que se prenden y apagan (Controller: no es un input nativo).
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm, useWatch } from "react-hook-form";
import { getErrorMessage } from "../lib/api";
import { GENRES, GENRE_LABELS, TITLE_TYPES, TYPE_LABELS } from "../lib/titles";
import {
  emptyTitle,
  titleSchema,
  toTitleFormValues,
  type TitleFormValues,
} from "../schemas/title.schema";
import type { Title } from "../types/title";
import { DateInput } from "./DateInput";
import { FormField } from "./FormField";
import { SelectField } from "./SelectField";
import { TextAreaField } from "./TextAreaField";
import { TitleImages } from "./TitleImages";
import { Button } from "./ui/Button";
import { Chip } from "./ui/Chip";

interface TitleFormProps {
  title: Title | null; // null = título nuevo (alta manual)
  onSave: (values: TitleFormValues) => Promise<void>;
  onCancel: () => void;
}

export const TitleForm = ({ title, onSave, onCancel }: TitleFormProps) => {
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(titleSchema),
    values: title ? toTitleFormValues(title) : emptyTitle,
  });
  // useWatch (no watch): se suscribe solo al tipo y es compatible con el React Compiler.
  const isSeries = useWatch({ control, name: "type" }) === "series";

  // Si guarda bien, el padre cierra el modal (y el formulario se desmonta). Si falla, el error queda a la vista.
  const onSubmit = async (values: TitleFormValues) => {
    try {
      await onSave(values);
    } catch (err) {
      setError("root.server", { message: getErrorMessage(err) });
    }
  };

  return (
    <>
      {/* Fuera del <form>: tiene sus propios botones y modales, y sube las imágenes por su cuenta (DF39). */}
      <TitleImages title={title} />
      <form
        onSubmit={handleSubmit(onSubmit)}
        noValidate
        aria-label={title ? `Editar ${title.title}` : "Nuevo título"}
        className="flex flex-col gap-3"
      >
        {title?.source === "tmdb" && (
          <p className="rounded bg-surface-2 p-2 text-xs text-muted">
            Título importado. El elenco, las temporadas y las plataformas se conservan como están.
          </p>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <SelectField label="Tipo" error={errors.type?.message} {...register("type")}>
            {TITLE_TYPES.map((type) => (
              <option key={type} value={type}>
                {TYPE_LABELS[type]}
              </option>
            ))}
          </SelectField>
          <FormField
            label="Título"
            type="text"
            error={errors.title?.message}
            {...register("title")}
          />
          <FormField
            label="Título original (opcional)"
            type="text"
            error={errors.originalTitle?.message}
            {...register("originalTitle")}
          />
          <Controller
            control={control}
            name="releaseDate"
            render={({ field }) => (
              <DateInput
                label={isSeries ? "Primer episodio (opcional)" : "Fecha de estreno (opcional)"}
                value={field.value}
                onChange={field.onChange}
                onBlur={field.onBlur}
                error={errors.releaseDate?.message}
              />
            )}
          />
          <FormField
            label={
              isSeries
                ? "Duración por episodio, en minutos (opcional)"
                : "Duración en minutos (opcional)"
            }
            type="number"
            inputMode="numeric"
            min={1}
            max={1000}
            error={errors.runtimeMinutes?.message}
            {...register("runtimeMinutes", { valueAsNumber: true })}
          />
          <FormField
            label="Puntaje de referencia, 0 a 10 (opcional)"
            type="number"
            inputMode="decimal"
            step="0.1"
            min={0}
            max={10}
            error={errors.tmdbRating?.message}
            {...register("tmdbRating", { valueAsNumber: true })}
          />
        </div>

        <FormField
          label={
            isSeries
              ? "Creadores, separados por coma (opcional)"
              : "Dirección, separada por coma (opcional)"
          }
          type="text"
          error={errors.directors?.message}
          {...register("directors")}
        />

        <Controller
          control={control}
          name="genres"
          render={({ field }) => (
            <fieldset className="flex flex-col gap-2 text-sm text-text">
              <legend className="mb-1">Géneros (hasta 10)</legend>
              <div className="flex flex-wrap gap-2">
                {GENRES.map((genre) => {
                  const selected = field.value.includes(genre);
                  return (
                    <Chip
                      key={genre}
                      active={selected}
                      onClick={() =>
                        field.onChange(
                          selected
                            ? field.value.filter((value) => value !== genre)
                            : [...field.value, genre],
                        )
                      }
                    >
                      {GENRE_LABELS[genre]}
                    </Chip>
                  );
                })}
              </div>
              {errors.genres && (
                <span role="alert" className="text-xs text-danger">
                  {errors.genres.message}
                </span>
              )}
            </fieldset>
          )}
        />

        <TextAreaField
          label="Sinopsis (opcional)"
          rows={4}
          error={errors.overview?.message}
          {...register("overview")}
        />

        <label className="flex items-center gap-2 text-sm text-text">
          <input type="checkbox" {...register("featured")} />
          Destacado (respaldo del carrusel del inicio)
        </label>

        {errors.root?.server && (
          <p role="alert" className="text-sm text-danger">
            {errors.root.server.message}
          </p>
        )}

        <div className="mt-2 flex justify-end gap-2">
          <Button variant="secondary" onClick={onCancel} disabled={isSubmitting}>
            Cancelar
          </Button>
          <Button type="submit" loading={isSubmitting}>
            {isSubmitting ? "Guardando..." : title ? "Guardar cambios" : "Crear título"}
          </Button>
        </div>
      </form>
    </>
  );
};
