// El store: un único objeto con todo el estado global. Cada reducer es una "rama" del árbol.
// La sesión no vive acá: la maneja useSession() de Better Auth (ver lib/auth-client.ts).
import { configureStore } from "@reduxjs/toolkit";
import { useDispatch, useSelector } from "react-redux";
import { cineboxApi } from "./api";
import { chatReducer } from "./chat";
import { searchReducer } from "./search";
import { swipeReducer } from "./swipe";

export const store = configureStore({
  reducer: {
    [cineboxApi.reducerPath]: cineboxApi.reducer, // state.cineboxApi -> caché de RTK Query
    chat: chatReducer, // conversación con el asistente (solo en memoria)
    search: searchReducer, // lo abierto desde cada búsqueda (solo en memoria)
    swipe: swipeReducer, // el mazo del Modo deslizar (solo en memoria)
  },
  // El middleware de RTK Query maneja la caché, el refetch y la invalidación por tags.
  middleware: (getDefaultMiddleware) => getDefaultMiddleware().concat(cineboxApi.middleware),
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;

// useSelector / useDispatch ya tipados con nuestro store.
export const useAppSelector = useSelector.withTypes<RootState>();
export const useAppDispatch = useDispatch.withTypes<AppDispatch>();
