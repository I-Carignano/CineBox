// Lo marcado en la tarjeta actual del Modo deslizar (F10, DF52): la calificación propia sale de `mia` del resumen
// (lo mismo que usa el detalle) y "en una lista", de las listas propias. mark() prende o apaga en el momento y
// guarda por detrás. ¿Qué veo hoy? (DF55) lo usa igual, sin pedir las listas (withLists).
import { skipToken } from "@reduxjs/toolkit/query";
import { getErrorMessage } from "../lib/api";
import { PICKER_MAX_LISTS } from "../lib/lists";
import { withChanges, type MarkChanges } from "../lib/swipe";
import { useAppDispatch } from "../store";
import { cineboxApi, useGetMyListsQuery, useGetRatingSummaryQuery } from "../store/api";
import { useSwipeWrite } from "./useSwipeWrite";
import { useToast } from "./useToast";

export const useSwipeMarks = (titleId: string | undefined, { withLists = true } = {}) => {
  const dispatch = useAppDispatch();
  const { showToast } = useToast();
  const write = useSwipeWrite();

  // currentData (no data): así nunca se muestran las marcas de la tarjeta anterior.
  const summary = useGetRatingSummaryQuery(titleId ? { titleId, season: null } : skipToken, {
    refetchOnMountOrArgChange: true,
  });
  const lists = useGetMyListsQuery(
    titleId && withLists ? { page: 1, limit: PICKER_MAX_LISTS, contiene: titleId } : skipToken,
    { refetchOnMountOrArgChange: true },
  );

  const mark = async (changes: MarkChanges) => {
    if (!titleId) return;
    dispatch(
      cineboxApi.util.updateQueryData("getRatingSummary", { titleId, season: null }, (draft) => {
        draft.mia = withChanges(draft.mia, changes);
      }),
    );
    try {
      await write(titleId, changes);
    } catch (err) {
      showToast(`No se pudo guardar: ${getErrorMessage(err)}`, "error");
      // Se vuelve a pedir para mostrar lo que realmente quedó.
      dispatch(cineboxApi.util.invalidateTags(["Ratings"]));
    }
  };

  return {
    mia: summary.currentData?.mia ?? null,
    ready: !!summary.currentData,
    failed: !!summary.error && !summary.currentData,
    retry: summary.refetch,
    inList: !!lists.currentData?.data.some((list) => list.contains),
    mark,
  };
};
