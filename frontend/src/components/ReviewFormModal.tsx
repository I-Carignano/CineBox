// Alta y edición de una reseña (calificación) desde el panel de admin (DF60, consigna §4.4 y §6.5).
// El título se elige con el selector de pósters (TitlePicker, DF62): una tarjeta con el póster y el nombre, y el botón
// "Elegir título" / "Cambiar título". Si es una serie, después se elige la temporada (o "Serie completa").
//   - Nueva: título, temporada, puntaje, reseña y marcas. POST /calificaciones, SIEMPRE a nombre del admin (DF59). Si ya
//     tiene una de ese título y temporada, el backend responde 409: se avisa "Ya tenés una reseña de este título" con
//     un botón para editarla (onEditExisting).
//   - Editar (de cualquier usuario): PATCH /calificaciones/:id. También se puede CAMBIAR EL TÍTULO y la temporada
//     (DF61): se manda titleId y season solo si cambiaron. Si el dueño ya tiene otra de ese destino, 409 (si la reseña
//     es del propio admin, con el botón para editar la que ya existe).
// React Hook Form + Zod (schemas/rating.schema.ts): el mismo puntaje en pasos de 0,5 y el mismo tope de reseña que el
// backend. Los cambios se ven en lo público porque las mutaciones invalidan el tag "Ratings".
import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { useMyReviewedTitleIds } from "../hooks/useMyReviewedTitleIds";
import { useToast } from "../hooks/useToast";
import { getErrorMessage, getErrorStatus } from "../lib/api";
import { useSession } from "../lib/auth-client";
import { formatYear } from "../lib/format";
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
import {
  useCreateRatingMutation,
  useGetTitleByIdQuery,
  useUpdateRatingMutation,
} from "../store/api";
import type { RatingView } from "../types/rating";
import type { Title } from "../types/title";
import { DateInput } from "./DateInput";
import { Modal } from "./Modal";
import { SelectField } from "./SelectField";
import { TextAreaField } from "./TextAreaField";
import { TitlePicker } from "./TitlePicker";
import { Button } from "./ui/Button";
import { FormError } from "./ui/FormError";
import { Poster } from "./ui/Poster";
import { Stars } from "./ui/Stars";

interface ReviewFormModalProps {
  // Sin reseña = crear una nueva.
  review?: RatingView;
  onClose: () => void;
  // El 409 ofrece abrir la que ya existe.
  onEditExisting: (titleId: string, season: number | null) => void;
}

const seasonOptionLabel = (number: number): string =>
  number === 0 ? "Especiales" : seasonLabel(number);

export const ReviewFormModal = ({ review, onClose, onEditExisting }: ReviewFormModalProps) => {
  const { showToast } = useToast();
  const [createRating] = useCreateRatingMutation();
  const [updateRating] = useUpdateRatingMutation();
  const { data: session } = useSession();
  // Título elegido en el selector: se guarda entero para mostrar su póster y las temporadas.
  const [picked, setPicked] = useState<Title | null>(null);
  const [picking, setPicking] = useState(false);
  // Al editar, el título actual (con sus temporadas) se pide aparte: la reseña solo trae nombre, póster y tipo.
  const { data: loaded } = useGetTitleByIdQuery(review?.titleId ?? "", { skip: !review });
  // El dueño ya tiene una reseña de ese título y temporada (respuesta 409).
  const [conflict, setConflict] = useState<{
    titleId: string;
    season: number | null;
    mine: boolean;
  } | null>(null);
  // "Ya reseñado" en el selector: solo si la reseña va a nombre del admin (nueva, o una propia). Una ajena choca con las
  // del otro usuario, que no conocemos: ahí lo decide el backend con el 409. El título actual no cuenta.
  const mine = !review || review.author.id === session?.user.id;
  const reviewed = useMyReviewedTitleIds(!mine);
  const reviewedOthers = mine
    ? new Set([...reviewed].filter((id) => id !== review?.titleId))
    : undefined;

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

  // Lo que se ve en la tarjeta: lo elegido; si no, el título actual de la reseña que se edita.
  const shown: Title | null = picked ?? loaded ?? null;
  const shownName = shown?.title ?? review?.title?.title;
  const shownType = shown?.type ?? review?.title?.type;
  const titleId = useWatch({ control, name: "titleId" });

  const pickTitle = (title: Title) => {
    setPicking(false);
    // El mismo título: no se toca nada (ni la temporada).
    if (title._id === titleId) return;
    setPicked(title);
    setConflict(null);
    setValue("titleId", title._id, { shouldValidate: true });
    setValue("season", "");
  };

  const onSubmit = async (values: AdminReviewFormValues) => {
    setConflict(null);
    try {
      if (review) {
        // titleId y season van solo si cambiaron (DF61): si no, el PATCH es el de siempre.
        const season = values.season === "" ? null : Number(values.season);
        const moved = values.titleId !== review.titleId;
        const data = {
          ...toAdminReviewPayload(values),
          ...(moved ? { titleId: values.titleId } : {}),
          ...(moved || season !== review.season ? { season } : {}),
        };
        await updateRating({ id: review._id, data }).unwrap();
        showToast("Guardaste los cambios de la reseña.");
      } else {
        await createRating(toCreateRatingPayload(values)).unwrap();
        showToast(`Creaste la reseña de "${picked?.title ?? "el título"}".`);
      }
      onClose();
    } catch (err) {
      if (getErrorStatus(err) === 409) {
        setConflict({
          titleId: values.titleId,
          season: values.season === "" ? null : Number(values.season),
          mine,
        });
        return;
      }
      setError("root.server", { message: getErrorMessage(err) });
    }
  };

  const subject = shownName;
  const seasons = shown?.type === "series" ? shown.seasons : [];

  return (
    <Modal
      title={review ? "Editar reseña" : "Nueva reseña"}
      onClose={onClose}
      dismissible={!isSubmitting}
      size="lg"
    >
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-4">
        {review && (
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 rounded bg-surface-2 p-3 text-sm">
            <dt className="text-muted">Autor</dt>
            <dd className="break-words">{authorName(review.author)}</dd>
          </dl>
        )}

        {/* El título: una tarjeta con el póster y el botón que abre el selector. */}
        <div className="flex flex-col gap-2">
          <span className="text-sm text-text">Título</span>
          <div className="flex items-center gap-3 rounded-xl border border-border bg-surface-2 p-3">
            {shownName ? (
              <>
                <Poster
                  title={shownName}
                  src={shown?.posterUrl ?? review?.title?.posterUrl ?? undefined}
                  className="w-16 shrink-0"
                />
                <div className="min-w-0 flex-1 text-sm">
                  <p className="font-semibold break-words">{shownName}</p>
                  <p className="text-xs text-muted">
                    {[
                      shownType && TYPE_LABELS[shownType],
                      shown?.releaseDate && formatYear(shown.releaseDate),
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </div>
              </>
            ) : (
              <p className="min-w-0 flex-1 text-sm text-muted">Todavía no elegiste un título.</p>
            )}
            <Button
              variant="secondary"
              size="sm"
              className="shrink-0"
              onClick={() => setPicking(true)}
            >
              {shownName ? "Cambiar título" : "Elegir título"}
            </Button>
          </div>
          {errors.titleId?.message && (
            <span role="alert" className="text-xs text-danger">
              {errors.titleId.message}
            </span>
          )}
          {shown?.type === "series" && (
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

        {conflict && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-300"
          >
            <span>
              {conflict.mine
                ? "Ya tenés una reseña de este título"
                : "Ese usuario ya tiene una reseña de este título"}
              {conflict.season !== null && ` (${seasonOptionLabel(conflict.season)})`}.
            </span>
            {conflict.mine && (
              <button
                type="button"
                onClick={() => onEditExisting(conflict.titleId, conflict.season)}
                className="font-medium underline"
              >
                Editarla
              </button>
            )}
          </div>
        )}

        <div className="flex flex-col gap-1">
          <span className="text-sm text-text">Puntaje</span>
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

      {picking && (
        <TitlePicker
          mode="single"
          heading="Elegí un título"
          current={shown}
          noteIds={reviewedOthers}
          noteLabel="Ya reseñado"
          confirmLabel="Aceptar"
          onConfirm={([title]) => pickTitle(title)}
          onClose={() => setPicking(false)}
        />
      )}
    </Modal>
  );
};
