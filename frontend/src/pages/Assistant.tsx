// Page "/asistente" (F8, DF43 y DF44), solo con sesión: el chat con el asistente de CineBox.
// La conversación vive en el store (store/chat.ts), solo en memoria: se conserva al navegar dentro de la app y se
// pierde al recargar o cerrar sesión. En cada pregunta se mandan los últimos 20 mensajes.
import { useEffect, useRef } from "react";
import { Link } from "react-router";
import { ChatComposer } from "../components/ChatComposer";
import { ChatMessageItem } from "../components/ChatMessageItem";
import { Button } from "../components/ui/Button";
import { AlertIcon, ChatIcon } from "../components/ui/icons";
import { CHAT_SUGGESTIONS } from "../lib/agent";
import { useSession } from "../lib/auth-client";
import { useAppDispatch, useAppSelector } from "../store";
import { askAssistant, resetChat } from "../store/chat";
import type { ChatEntry } from "../types/agent";

const NO_ENTRIES: ChatEntry[] = []; // siempre el mismo array: no dispara el efecto del scroll

export const Assistant = () => {
  const { data: session } = useSession();
  const userId = session?.user.id;
  const dispatch = useAppDispatch();
  const chat = useAppSelector((state) => state.chat);
  // Si la sesión cambió de usuario sin recargar, la conversación anterior no se muestra.
  const mine = chat.ownerId === userId;
  const entries = mine ? chat.entries : NO_ENTRIES;
  const pending = mine && chat.requestId !== null;
  const failure = mine ? chat.failure : null;
  const logRef = useRef<HTMLDivElement>(null);
  const initialEntries = useRef(entries); // lo que ya estaba al entrar a la página

  // La página es de alto fijo: se entra siempre desde arriba, aunque la anterior estuviera desplazada.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  // Baja solo hasta lo último (mensaje, "Pensando…" o error). Una respuesta nueva más alta que el chat se muestra
  // desde su primer renglón, para leerla de arriba hacia abajo. Al volver a la página queda al final, sin animación.
  useEffect(() => {
    const log = logRef.current;
    if (!log) return;
    let top = log.scrollHeight;
    const restored = entries === initialEntries.current;
    const answer =
      !restored &&
      entries.at(-1)?.role === "assistant" &&
      log.querySelector(":scope > ul > li:last-child");
    if (answer) {
      const start =
        answer.getBoundingClientRect().top - log.getBoundingClientRect().top + log.scrollTop - 8;
      top = Math.min(start, log.scrollHeight - log.clientHeight);
    }
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    log.scrollTo({ top, behavior: restored || reduceMotion ? "auto" : "smooth" });
  }, [entries, pending, failure]);

  // `history` termina en un mensaje del usuario que todavía no tiene respuesta.
  const ask = (history: ChatEntry[]) => {
    if (userId) void dispatch(askAssistant({ history, userId }));
  };

  const send = (content: string) => ask([...entries, { role: "user", content }]);

  return (
    // Alto = ventana menos header, márgenes del Layout y, en celular, la barra inferior: así el cuadro de mensaje
    // queda fijo abajo y solo se desplaza la conversación.
    <section className="mx-auto flex h-[calc(100dvh-10rem-env(safe-area-inset-bottom)-1px)] min-h-96 w-full max-w-3xl flex-col gap-2 sm:h-[calc(100dvh-11rem-env(safe-area-inset-bottom)-1px)] md:h-[calc(100dvh-7rem-1px)]">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-semibold">Asistente</h1>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => dispatch(resetChat())}
          disabled={entries.length === 0}
        >
          Nueva conversación
        </Button>
      </div>

      <div
        ref={logRef}
        role="log"
        aria-label="Conversación con el asistente"
        tabIndex={0}
        className="min-h-0 flex-1 overflow-y-auto rounded-xl border border-border p-3"
      >
        {entries.length === 0 ? (
          <div className="flex min-h-full flex-col items-center justify-center gap-4 text-center">
            <ChatIcon className="size-10 text-gold" />
            <div>
              <h2 className="text-lg font-semibold">¿Qué querés ver?</h2>
              <p className="mt-1 text-sm text-muted">
                Busco en el catálogo, miro tus calificaciones y listas y te recomiendo.
              </p>
            </div>
            <ul className="flex w-full max-w-md flex-col gap-2">
              {CHAT_SUGGESTIONS.map((suggestion) => (
                <li key={suggestion}>
                  <button
                    type="button"
                    onClick={() => send(suggestion)}
                    className="w-full rounded-[10px] border border-border bg-surface px-3 py-2 text-sm transition hover:border-gold hover:text-gold"
                  >
                    {suggestion}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <ul className="flex flex-col gap-3">
            {entries.map((entry, index) => (
              <ChatMessageItem key={index} entry={entry} />
            ))}
          </ul>
        )}

        {pending && (
          <p role="status" className="mt-3 flex items-center gap-2 text-sm text-muted">
            <span
              aria-hidden="true"
              className="size-4 animate-spin rounded-full border-2 border-gold border-r-transparent"
            />
            Pensando…
          </p>
        )}

        {failure && (
          <div
            role="alert"
            className="mt-3 flex flex-wrap items-center gap-3 rounded-[10px] border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-red-300"
          >
            <AlertIcon className="size-5 shrink-0" />
            <span className="min-w-0 flex-1">{failure.message}</span>
            {failure.retry && (
              <Button variant="secondary" size="sm" onClick={() => ask(entries)}>
                Reintentar
              </Button>
            )}
            {failure.login && (
              // Link común (recarga la app): así se vuelve a leer la sesión.
              <a href="/login" className="text-gold underline">
                Ingresar
              </a>
            )}
          </div>
        )}
      </div>

      <ChatComposer busy={pending} onSend={send} />
      <p className="text-center text-[11px] leading-tight text-muted">
        Tus mensajes y tus datos de CineBox se procesan con Groq para responderte.{" "}
        <Link to="/privacidad" className="underline hover:text-text">
          Privacidad
        </Link>
      </p>
    </section>
  );
};
