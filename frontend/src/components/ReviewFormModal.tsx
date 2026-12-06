// Alta y edición de una reseña (calificación) desde el panel de admin (DF60, consigna §4.4 y §6.5).
//   - Nueva: se busca el título, si es una serie se elige la temporada (o "Serie completa") y se cargan puntaje, reseña
//     y marcas. POST /calificaciones, SIEMPRE a nombre del admin (DF59). Si ya tiene una de ese título y temporada, el
//     backend responde 409: se avisa "Ya tenés una reseña de este título" con un botón para editarla (onEditExisting).
//   - Editar (de cualquier usuario): el título y la temporada son la clave y no se cambian; PATCH /calificaciones/:id.
// React Hook Form + Zod (schemas/rating.schema.ts): el mismo puntaje en pasos de 0,5 y el mismo tope de reseña que el
// backend. Los cambios se ven en lo público porque las mutaciones invalidan el tag "Ratings".
import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { useToast } from "../hooks/useToast";
import { getErrorMessage, getErrorStatus } from "../lib/api";
import { authorName, formatScore, REVIEW_MAX, seasonLabel, todayISO } from "../lib/ratings";
import { TYPE_LABELS } from "../lib/titles";
import {
  adminReviewFormSchema,
  emptyAdminReview,
  toAdminReviewFormValues,
  toAdminReviewPayload,
  toCreateRatingPayload,
  type AdminReviewFormValues,
} from "../schemas/rating.schema";
import { useCreateRatingMutation, useUpdateRatingMutation } from "../store/api";
import type { RatingView } from "../types/rating";
import type { Title } from "../types/title";
import { DateInput } from "./DateInput";
import { Modal } from "./Modal";
import { SelectField } from "./SelectField";
import { TextAreaField } from "./TextAreaField";
import { TitleSearch } from "./TitleSearch";
import { Button } from "./ui/Button";
import { FormError } from "./ui/FormError";
import { Stars } from "./ui/Stars";

interface ReviewFormModalProps {
  // Sin reseña = crear una nueva.
  review?: RatingView;
  onClose: () => void;
  // El 409 ofrece abrir la que ya existe.
  onEditExisting: (titleId: string, season: number | null) => void;
}

const seasonOptionLabel = (number: number): string => (number === 0 ? "Especiales" : seasonLabel(number));

export const ReviewFormModal = ({ review, onClose, onEditExisting }: ReviewFormModalProps) => {
  const { showToast } = useToast();
  const [createRating] = useCreateRatingMutation();
  const [updateRating] = useUpdateRatingMutation();
  // Título elegido (solo en "Nueva"): se guarda entero para mostrar su nombre y las temporadas.
  const [picked, setPicked] = useState<Title | null>(null);
  // Hay una reseña propia de ese título y temporada (respuesta 409).
  const [conflict, setConflict] = useState<{ titleId: string; season: number | null } | null>(null);

  const {
    control,
    register,
    handleSubmit,
    setError,
    setValue,
    clearErrors,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(adminReviewFormSchema),
    defaultValues: review ? toAdminReviewFormValues(review) : emptyAdminReview,
  });
  const text = useWatch({ control, name: "review" });
  const watched = useWatch({ control, name: "watched" });
  const score = useWatch({ control, name: "score" });

  const pickTitle = (title: Title) => {
    setPicked(title);
    setConflict(null);
    setValue("titleId", title._id, { shouldValidate: true });
    setValue("season", "");
  };

  const clearTitle = () => {
    setPicked(null);
    setConflict(null);
    setValue("titleId", "");
    setValue("season", "");
  };

  const onSubmit = async (values: AdminReviewFormValues) => {
    setConflict(null);
    try {
      if (review) {
        await updateRating({ id: review._id, data: toAdminReviewPayload(values) }).unwrap();
        showToast("Guardaste los cambios de la reseña.");
      } else {
        await createRating(toCreateRatingPayload(values)).unwrap();
        showToast(`Creaste la reseña de "${picked?.title ?? "el título"}".`);
      }
      onClose();
    } catch (err) {
      if (!review && getErrorStatus(err) === 409) {
        setConflict({ titleId: values.titleId, season: values.season === "" ? null : Number(values.season) });
        return;
      }
      setError("root.server", { message: getErrorMessage(err) });
    }
  };

  const subject = review?.title?.title ?? picked?.title;
  const seasons = picked?.type === "series" ? picked.seasons : [];

  return (
    <Modal
      title={review ? "Editar reseña" : "Nueva reseña"}
      onClose={onClose}
      dismissible={!isSubmitting}
      size="lg"
    >
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-4">
        {review ? (
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 rounded bg-surface-2 p-3 text-sm">
            <dt className="text-muted">Título</dt>
            <dd className="font-medium break-words">
              {review.title?.title ?? "—"}
              {review.season !== null && (
                <span className="text-muted"> · {seasonOptionLabel(review.season)}</span>
              )}
            </dd>
            <dt className="text-muted">Autor</dt>
            <dd className="break-words">{authorName(review.author)}</dd>
          </dl>
        ) : picked ? (
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="text-muted">Título:</span>
              <span className="inline-flex items-center gap-2 rounded-full bg-gold px-3 py-1 font-medium text-on-gold">
                {picked.title}
                <span className="text-xs font-normal">({TYPE_LABELS[picked.type]})</span>
                <button
                  type="button"
                  onClick={clearTitle}
                  aria-label="Cambiar el título"
                  className="font-bold"
                >
                  ✕
                </button>
              </span>
            </div>
            {picked.type === "series" && (
              <SelectField label="Temporada" error={errors.season?.message} {...register("season")}>
                <option value="">Serie completa</option>
                {seasons.map((season) => (
                  <option key={season.number} value={String(season.number)}>
                    {seasonOptionLabel(season.number)}
                  </option>
                ))}
              </SelectField>
            )}
          </div>
        ) : (
          <TitleSearch error={errors.titleId?.message} onPick={pickTitle} />
        )}

        {conflict && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-300"
          >
            <span>
              Ya tenés una reseña de este título
              {conflict.season !== null && ` (${seasonOptionLabel(conflict.season)})`}.
            </span>
            <button
              type="button"
              onClick={() => onEditExisting(conflict.titleId, conflict.season)}
              className="font-medium underline"
            >
              Editarla
            </button>
          </div>
        )}

        <div className="flex flex-col gap-1">
          <span className="text-sm text-text">
            Puntaje
          </span>
          <div className="flex flex-wrap items-center gap-3">
            <Controller
              control={control}
              name="score"
              render={({ field }) => (
                <Stars
                  value={field.value}
                  size="lg"
                  label={`Puntaje${subject ? ` para ${subject}` : ""}`}
                  onChange={field.onChange}
                />
              )}
            />
            <span className="text-xs text-muted" aria-live="polite">
              {score > 0 ? `${formatScore(score)} / 5` : "Sin puntaje · de a media estrella"}
            </span>
          </div>
        </div>

        <div className="flex flex-col gap-1">
          <TextAreaField
            label="Reseña"
            rows={4}
            maxLength={REVIEW_MAX}
            placeholder="Escribí la reseña (opcional si cargás un puntaje o una marca)"
            error={errors.review?.message}
            {...register("review")}
          />
          <span
            className={`self-end text-xs ${text.length >= REVIEW_MAX ? "text-danger" : "text-muted"}`}
          >
            {text.length}/{REVIEW_MAX}
          </span>
        </div>

        <fieldset className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
          <legend className="mb-1 text-text">Marcas</legend>
          <label className="inline-flex items-center gap-2">
            <input type="checkbox" {...register("watched")} className="size-4 accent-gold" />
            La vi
          </label>
          <label className="inline-flex items-center gap-2">
            <input type="checkbox" {...register("liked")} className="size-4 accent-gold" />
            Me gusta
          </label>
          <label className="inline-flex items-center gap-2">
            <input type="checkbox" {...register("watchlist")} className="size-4 accent-gold" />
            Para ver
          </label>
          <label className="inline-flex items-center gap-2">
            <input type="checkbox" {...register("hasSpoilers")} className="size-4 accent-gold" />
            Tiene spoilers
          </label>
        </fieldset>

        {/* La fecha solo tiene sentido si está vista: marcada, o con puntaje (puntuar la marca como vista). */}
        {(watched || score > 0) && (
          <div className="max-w-xs">
            <Controller
              control={control}
              name="watchedAt"
              render={({ field }) => (
                <DateInput
                  label="Fecha en que se vio (opcional)"
                  value={field.value}
                  onChange={(value) => {
                    clearErrors("watchedAt");
                    field.onChange(value);
                  }}
                  onBlur={field.onBlur}
                  max={todayISO()}
                  error={errors.watchedAt?.message}
                />
              )}
            />
          </div>
        )}

        <FormError message={errors.root?.server?.message} />

        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>
            Cancelar
          </Button>
          <Button type="submit" loading={isSubmitting}>
            {isSubmitting ? "Guardando..." : review ? "Guardar cambios" : "Crear reseña"}
          </Button>
        </div>
      </form>
    </Modal>
  );
};
