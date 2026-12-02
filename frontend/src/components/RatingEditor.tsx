// "Tu nota" (solo con sesión): estrellas grandes y la reseña propia de un título o de una temporada.
//   - Estrellas: se guardan al tocarlas (PUT { score }); volver a tocar la misma la saca (score: null).
//     Puntuar la marca como vista (lo hace el backend).
//   - Reseña: textarea (máx. 2000, con contador), "Tiene spoilers" y, si está vista, la fecha en que la vio.
//     Se guarda con "Guardar reseña" (RHF + Zod).
//   - "Borrar mi calificación": borra todo para siempre (modal rojo).
// El formulario usa `values` con keepDirtyValues: cuando la calificación cambia por otro lado (una estrella o
// un botón redondo), se actualiza lo que no se tocó y no se pierde lo que se está escribiendo.
import { zodResolver } from "@hookform/resolvers/zod";
import { useMemo, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { useToast } from "../hooks/useToast";
import { getErrorMessage } from "../lib/api";
import { formatScore, REVIEW_MAX, seasonLabel, todayISO } from "../lib/ratings";
import {
  reviewFormSchema,
  toReviewFormValues,
  toReviewPayload,
  type ReviewFormValues,
} from "../schemas/rating.schema";
import { useDeleteRatingMutation, useUpsertRatingMutation } from "../store/api";
import type { Rating } from "../types/rating";
import { ConfirmDialog } from "./ConfirmDialog";
import { DateInput } from "./DateInput";
import { TextAreaField } from "./TextAreaField";
import { Button } from "./ui/Button";
import { FormError } from "./ui/FormError";
import { Stars } from "./ui/Stars";

interface RatingEditorProps {
  titleId: string;
  titleName: string;
  // null = la película o la serie completa
  season: number | null;
  mine: Rating | null;
}

export const RatingEditor = ({ titleId, titleName, season, mine }: RatingEditorProps) => {
  const { showToast } = useToast();
  const [upsertRating] = useUpsertRatingMutation();
  const [deleteRating, { isLoading: isDeleting }] = useDeleteRatingMutation();
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  // Puntaje elegido mientras se guarda: las estrellas lo muestran ya, sin esperar la respuesta.
  const [pendingScore, setPendingScore] = useState<number | null>(null);

  const subject = season === null ? titleName : `${titleName} (${seasonLabel(season)})`;
  const values = useMemo(() => toReviewFormValues(mine), [mine]);

  const {
    control,
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting, isDirty },
  } = useForm({
    resolver: zodResolver(reviewFormSchema),
    values,
    resetOptions: { keepDirtyValues: true },
  });
  const review = useWatch({ control, name: "review" });

  const saveScore = async (score: number) => {
    // Sin calificación y sin puntaje no hay nada que sacar.
    if (score === 0 && !mine?.score) return;
    setPendingScore(score);
    try {
      await upsertRating({ titleId, data: { season, score: score > 0 ? score : null } }).unwrap();
      showToast(score > 0 ? `Tu nota: ${formatScore(score)} / 5.` : "Sacaste tu nota.");
    } catch (err) {
      showToast(`No se pudo guardar tu nota: ${getErrorMessage(err)}`, "error");
    } finally {
      setPendingScore(null);
    }
  };

  const onSubmit = async (formValues: ReviewFormValues) => {
    // Sin calificación previa, guardar una reseña vacía crearía una calificación vacía.
    if (!mine && !formValues.review.trim()) {
      setError("review", { message: "Escribí tu reseña antes de guardar." });
      return;
    }
    try {
      await upsertRating({
        titleId,
        data: toReviewPayload(formValues, season, mine?.watched ?? false),
      }).unwrap();
      showToast(formValues.review.trim() ? "Guardamos tu reseña." : "Sacaste tu reseña.");
    } catch (err) {
      setError("root.server", { message: getErrorMessage(err) });
      showToast("No se pudo guardar la reseña.", "error");
    }
  };

  const handleDelete = async () => {
    if (!mine) return;
    try {
      await deleteRating({ id: mine._id }).unwrap();
      showToast("Borraste tu calificación.");
    } catch (err) {
      showToast(`No se pudo borrar la calificación: ${getErrorMessage(err)}`, "error");
    } finally {
      setConfirmingDelete(false);
    }
  };

  const score = pendingScore ?? mine?.score ?? 0;

  return (
    <div className="flex flex-col gap-5">
      {mine && !mine.active && (
        <p
          role="status"
          className="rounded border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-300"
        >
          Un moderador ocultó tu reseña: vos la seguís viendo, pero no aparece en la lista pública.
        </p>
      )}

      <div className="flex flex-col items-center gap-2 sm:items-start">
        <h3 className="text-sm font-medium text-muted">Tu nota</h3>
        <Stars value={score} size="lg" label={`Tu nota para ${subject}`} onChange={saveScore} />
        <p className="text-xs text-muted" aria-live="polite">
          {score > 0
            ? `${formatScore(score)} / 5 · tocá la misma estrella para sacarla`
            : "Sin nota · podés poner medias estrellas"}
        </p>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <TextAreaField
            label="Tu reseña"
            rows={4}
            maxLength={REVIEW_MAX}
            placeholder="¿Qué te pareció?"
            error={errors.review?.message}
            {...register("review")}
          />
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            {/* Sin reseña no se manda (toReviewPayload lo pone en false). No se deshabilita: RHF no lee los disabled. */}
            <label className="inline-flex items-center gap-2">
              <input type="checkbox" {...register("hasSpoilers")} className="size-4 accent-gold" />
              Tiene spoilers
            </label>
            <span
              className={`text-xs ${review.length >= REVIEW_MAX ? "text-danger" : "text-muted"}`}
            >
              {review.length}/{REVIEW_MAX}
            </span>
          </div>
        </div>

        {/* La fecha solo tiene sentido si está marcada como vista ("Ya la vi" o una nota). */}
        {mine?.watched && (
          <div className="max-w-xs">
            <Controller
              control={control}
              name="watchedAt"
              render={({ field }) => (
                <DateInput
                  label="¿Cuándo la viste?"
                  value={field.value}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  max={todayISO()}
                  error={errors.watchedAt?.message}
                />
              )}
            />
          </div>
        )}

        <FormError message={errors.root?.server?.message} />

        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button type="submit" loading={isSubmitting} disabled={!isDirty}>
            {isSubmitting ? "Guardando..." : "Guardar reseña"}
          </Button>
          {mine && (
            <Button
              variant="secondary"
              onClick={() => setConfirmingDelete(true)}
              className="border-danger/60 text-red-400 hover:bg-danger/10"
            >
              Borrar mi calificación
            </Button>
          )}
        </div>
      </form>

      {confirmingDelete && mine && (
        <ConfirmDialog
          title="Borrar tu calificación"
          message="Se borra para siempre: la nota, la reseña y las marcas de Me gusta, Ya la vi y Para ver. No se puede deshacer."
          summary={[
            { label: "Título", value: subject },
            ...(mine.score ? [{ label: "Nota", value: `${formatScore(mine.score)} / 5` }] : []),
          ]}
          confirmLabel="Borrar"
          busyLabel="Borrando..."
          danger
          busy={isDeleting}
          onConfirm={handleDelete}
          onCancel={() => setConfirmingDelete(false)}
        />
      )}
    </div>
  );
};
