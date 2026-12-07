// El mazo del Modo deslizar (F10, DF52): pide los lotes con RTK Query, pide el siguiente cuando quedan pocas
// tarjetas, pasa a la siguiente y vuelve a las anteriores. Pasar no guarda nada: los ids de las ya pasadas viajan en
// el pedido siguiente para que no vuelvan (DF53). El estado vive en store/swipe.ts; las marcas de cada tarjeta, en
// useSwipeMarks.
import { useEffect } from "react";
import { getErrorMessage } from "../lib/api";
import { EXCLUDE_MAX, REFILL_AT, type DeckType } from "../lib/swipe";
import { useAppDispatch, useAppSelector } from "../store";
import { useGetDeckQuery } from "../store/api";
import { batchReceived, cardPassed, cardReturned, moreAsked } from "../store/swipe";
import type { HomeCard } from "../types/home";

export const useSwipeDeck = (type: DeckType) => {
  const dispatch = useAppDispatch();
  const { queues, history, saving, asked, exclude, personalized } = useAppSelector(
    (state) => state.swipe,
  );
  const queue = queues[type];
  const passed = new Set(history.map((entry) => entry.card.id));
  const pending = queue.filter((card) => !passed.has(card.id));

  // Pide de nuevo al volver a la página y cuando cambia `exclude`: lo que ya está en el mazo no se mueve, lo nuevo va
  // al final.
  const { currentData, fulfilledTimeStamp, error, isFetching, refetch } = useGetDeckQuery(
    { type, exclude },
    { refetchOnMountOrArgChange: true },
  );

  useEffect(() => {
    if (currentData) {
      dispatch(
        batchReceived({
          type,
          cards: currentData.data,
          personalized: currentData.meta.personalized === true,
        }),
      );
    }
  }, [currentData, fulfilledTimeStamp, type, dispatch]);

  // true en el instante entre que llega un lote y se suma al mazo.
  const unmerged = !!currentData?.data.some(
    (card) => !passed.has(card.id) && !queue.some((item) => item.id === card.id),
  );

  // Pide el lote siguiente cuando quedan pocas, una sola vez por cada cantidad pendiente. Espera a que no haya
  // cambios guardándose: el backend todavía podría devolver esas tarjetas.
  const key = `${type}:${pending.length}`;
  const settled = !isFetching && saving === 0 && !unmerged;

  useEffect(() => {
    if ((!currentData && !error) || !settled || pending.length > REFILL_AT || asked === key) return;
    // Al cambiar `exclude`, RTK Query pide el lote solo. Si es la misma de antes, no hay nada nuevo que preguntar.
    dispatch(
      moreAsked({ key, exclude: history.map((entry) => entry.card.id).slice(-EXCLUDE_MAX) }),
    );
  }, [currentData, error, settled, pending.length, asked, key, history, dispatch]);

  // "empty" recién cuando ya se volvió a preguntar sin nada pendiente y no llegó nada nuevo.
  let status: "cards" | "loading" | "error" | "empty" = "loading";
  if (pending.length > 0) status = "cards";
  else if (error) status = "error";
  else if (currentData && settled && asked === key) status = "empty";

  const next = (card: HomeCard) => dispatch(cardPassed({ card, type }));

  // Vuelve a la tarjeta anterior, con lo que se le marcó. Devuelve el chip en el que estaba, o null si no hay.
  const back = (): DeckType | null => {
    const previous = history.at(-1);
    if (!previous) return null;
    dispatch(cardReturned());
    return previous.type;
  };

  return {
    status,
    // true: el mazo salió del historial; false: son los destacados; null: todavía no llegó nada.
    personalized: personalized[type],
    current: pending[0],
    following: pending[1],
    errorMessage: error ? getErrorMessage(error) : "",
    retrying: isFetching,
    retry: refetch,
    canGoBack: history.length > 0,
    next,
    back,
  };
};
