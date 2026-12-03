// La conversación con el asistente (F8, DF44), SOLO en memoria: ni base, ni localStorage, ni sessionStorage. Así se
// conserva al navegar dentro de la app y se borra con "Nueva conversación" o al recargar la página (cerrar sesión
// recarga, ver handleLogout en Layout).
import { createAsyncThunk, createSlice } from "@reduxjs/toolkit";
import { toChatFailure, toRequestMessages, type ChatFailure } from "../lib/agent";
import type { ChatEntry, ChatReply } from "../types/agent";
import { cineboxApi } from "./api";

interface ChatState {
  ownerId: string | null; // de qué usuario es: no se le muestra a otra cuenta
  entries: ChatEntry[];
  requestId: string | null; // el pedido en curso, si hay
  failure: ChatFailure | null;
}

const initialState: ChatState = { ownerId: null, entries: [], requestId: null, failure: null };

// `history` termina en un mensaje del usuario que todavía no tiene respuesta. El pedido no depende de la página: si
// se sale mientras espera, la respuesta (o el error) igual queda acá y se ve al volver.
export const askAssistant = createAsyncThunk<
  ChatReply,
  { history: ChatEntry[]; userId: string },
  { rejectValue: ChatFailure }
>("chat/ask", async ({ history }, { dispatch, rejectWithValue }) => {
  const request = cineboxApi.endpoints.sendChat.initiate(
    { messages: toRequestMessages(history) },
    { track: false }, // la respuesta se guarda en este slice, no en la caché de RTK Query
  );
  try {
    return await dispatch(request).unwrap();
  } catch (error) {
    return rejectWithValue(toChatFailure(error));
  }
});

const chatSlice = createSlice({
  name: "chat",
  initialState,
  reducers: {
    resetChat: () => initialState,
  },
  extraReducers: (builder) => {
    builder
      .addCase(askAssistant.pending, (state, { meta }) => {
        state.ownerId = meta.arg.userId;
        state.entries = meta.arg.history;
        state.requestId = meta.requestId;
        state.failure = null;
      })
      // Si el id no coincide, esa conversación ya se descartó: la respuesta se ignora.
      .addCase(askAssistant.fulfilled, (state, { meta, payload }) => {
        if (meta.requestId !== state.requestId) return;
        state.entries.push({ role: "assistant", content: payload.reply, titles: payload.titles });
        state.requestId = null;
      })
      .addCase(askAssistant.rejected, (state, { meta, payload }) => {
        if (meta.requestId !== state.requestId) return;
        state.failure = payload ?? { message: "No se pudo enviar el mensaje.", retry: true };
        state.requestId = null;
      });
  },
});

export const { resetChat } = chatSlice.actions;
export const chatReducer = chatSlice.reducer;
