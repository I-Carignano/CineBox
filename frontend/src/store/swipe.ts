// Estado del Modo deslizar (F10, DF52), SOLO en memoria: el mazo de cada chip y el historial de las tarjetas que ya
// se pasaron, para volver atrás. Así, al volver del detalle o cambiar de chip, se sigue en la misma tarjeta. Se borra
// al recargar y al cerrar sesión (que recarga). Las tarjetas llegan con RTK Query: acá se van juntando los lotes sin
// reordenar lo que ya está. Lo marcado en cada título no se guarda acá: sale de la calificación.
import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import type { DeckType } from "../lib/swipe";
import type { HomeCard } from "../types/home";

interface HistoryEntry {
  card: HomeCard;
  type: DeckType; // el chip en el que se pasó
}

interface SwipeState {
  queues: Record<DeckType, HomeCard[]>;
  history: HistoryEntry[]; // las tarjetas pasadas, la última al final; valen para los tres chips
  saving: number; // cambios que todavía se están guardando
  asked: string; // "chip:pendientes" del último pedido de más tarjetas, para no repetirlo
  exclude: string[]; // ids que ese pedido mandó para que no vuelvan
  personalized: Record<DeckType, boolean | null>; // meta.personalized del último lote de cada chip (null = no llegó)
}

const initialState: SwipeState = {
  queues: { all: [], movie: [], series: [] },
  history: [],
  saving: 0,
  asked: "",
  exclude: [],
  personalized: { all: null, movie: null, series: null },
};

const swipeSlice = createSlice({
  name: "swipe",
  initialState,
  reducers: {
    // Un lote nuevo: lo que no estaba va al final.
    batchReceived: (
      state,
      { payload }: PayloadAction<{ type: DeckType; cards: HomeCard[]; personalized: boolean }>,
    ) => {
      state.personalized[payload.type] = payload.personalized;
      const queue = state.queues[payload.type];
      const known = new Set(queue.map((card) => card.id));
      queue.push(...payload.cards.filter((card) => !known.has(card.id)));
    },
    moreAsked: (state, { payload }: PayloadAction<{ key: string; exclude: string[] }>) => {
      state.asked = payload.key;
      state.exclude = payload.exclude;
    },
    cardPassed: (state, { payload }: PayloadAction<HistoryEntry>) => {
      state.history.push(payload);
    },
    // Vuelve a la tarjeta anterior: queda al frente del mazo de su chip.
    cardReturned: (state) => {
      const entry = state.history.pop();
      if (!entry) return;
      const { card, type } = entry;
      state.queues[type] = [card, ...state.queues[type].filter((item) => item.id !== card.id)];
    },
    saveStarted: (state) => {
      state.saving += 1;
    },
    saveEnded: (state) => {
      state.saving -= 1;
    },
  },
});

export const { batchReceived, moreAsked, cardPassed, cardReturned, saveStarted, saveEnded } =
  swipeSlice.actions;
export const swipeReducer = swipeSlice.reducer;
