// Un mensaje del chat (F8): burbuja del usuario (a la derecha) o del asistente (a la izquierda) y, debajo de la
// respuesta, las tarjetas de los títulos que nombra. El texto va tal cual llega (nunca como HTML).
import { Link } from "react-router";
import { TYPE_LABELS } from "../lib/titles";
import type { ChatEntry, ChatTitle } from "../types/agent";
import { Carousel } from "./ui/Carousel";
import { Poster } from "./ui/Poster";

const bubbleClass =
  "max-w-[88%] rounded-2xl border px-3.5 py-2 text-sm break-words whitespace-pre-wrap";

// `from` en el state: "← Volver" del detalle regresa al asistente.
const ChatTitleCard = ({ title }: { title: ChatTitle }) => (
  <Link
    to={`/titulos/${title.id}`}
    state={{ from: "/asistente" }}
    className="group flex flex-col gap-1"
  >
    <Poster
      title={title.title}
      src={title.posterUrl ?? undefined}
      className="w-full ring-gold transition group-hover:ring-2"
    />
    <span className="line-clamp-2 text-xs font-semibold group-hover:text-gold">{title.title}</span>
    <span className="text-[11px] text-muted">
      {[title.year, TYPE_LABELS[title.type]].filter(Boolean).join(" · ")}
    </span>
  </Link>
);

export const ChatMessageItem = ({ entry }: { entry: ChatEntry }) => {
  const mine = entry.role === "user";

  return (
    <li className="flex min-w-0 flex-col gap-2">
      <p
        className={`${bubbleClass} ${
          mine
            ? "self-end rounded-br-sm border-gold/40 bg-gold-soft"
            : "self-start rounded-bl-sm border-border bg-surface"
        }`}
      >
        <span className="sr-only">{mine ? "Vos: " : "Asistente: "}</span>
        {entry.content}
      </p>
      {entry.titles && entry.titles.length > 0 && (
        <div className="px-1">
          <Carousel label="Títulos de la respuesta" itemClassName="w-24 sm:w-28">
            {entry.titles.map((title) => (
              <ChatTitleCard key={title.id} title={title} />
            ))}
          </Carousel>
        </div>
      )}
    </li>
  );
};
