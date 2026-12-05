// Guarda un cambio de calificación del Modo deslizar (F10, DF52): PUT solo con lo que cambia y, si la calificación
// queda vacía, DELETE. Las escrituras van en fila (una atrás de otra, también si se sale de la página): así el
// DELETE de un botón apagado nunca borra lo que se prendió después.
import { isEmptyRating, type MarkChanges } from "../lib/swipe";
import { useAppDispatch } from "../store";
import { useDeleteRatingMutation, useUpsertRatingMutation } from "../store/api";
import { saveEnded, saveStarted } from "../store/swipe";

let queue: Promise<unknown> = Promise.resolve();

export const useSwipeWrite = () => {
  const dispatch = useAppDispatch();
  const [upsertRating] = useUpsertRatingMutation();
  const [deleteRating] = useDeleteRatingMutation();

  return (titleId: string, changes: MarkChanges): Promise<void> => {
    dispatch(saveStarted());
    const run = queue.then(async () => {
      const rating = await upsertRating({ titleId, data: { season: null, ...changes } }).unwrap();
      if (isEmptyRating(rating)) await deleteRating({ id: rating._id }).unwrap();
    });
    // Si uno falla, la fila sigue.
    queue = run.catch(() => {});
    return run.finally(() => dispatch(saveEnded()));
  };
};
