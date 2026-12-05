// Qué títulos se abrieron desde cada búsqueda de /buscar (DF49), SOLO en memoria: alcanza para que la grilla no se
// reordene al volver atrás o al repetir la búsqueda. Se borra al recargar la página.
import { createSlice, type PayloadAction } from "@reduxjs/toolkit";

interface SearchState {
  opened: Record<string, string[]>; // búsqueda -> claves de los títulos abiertos
}

const initialState: SearchState = { opened: {} };

const searchSlice = createSlice({
  name: "search",
  initialState,
  reducers: {
    resultOpened: (state, { payload }: PayloadAction<{ search: string; key: string }>) => {
      const keys = state.opened[payload.search] ?? [];
      if (!keys.includes(payload.key)) state.opened[payload.search] = [...keys, payload.key];
    },
  },
});

export const { resultOpened } = searchSlice.actions;
export const searchReducer = searchSlice.reducer;
