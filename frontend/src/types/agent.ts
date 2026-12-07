// Chat del asistente (F8, DF43): espeja el body y la respuesta de POST /api/agente/chat.
import type { TitleType } from "../lib/titles";

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  titleIds?: string[]; // solo en respuestas del asistente: ids de las tarjetas que mostró (DF68), para no repetirlas
}

// Un título que nombra la respuesta: alcanza para su tarjeta y su link al detalle.
export interface ChatTitle {
  id: string;
  title: string;
  year: number | null;
  type: TitleType;
  posterUrl: string | null;
}

export interface ChatReply {
  reply: string;
  titles: ChatTitle[];
}

// Un mensaje en pantalla; las respuestas traen además sus tarjetas.
export interface ChatEntry extends ChatMessage {
  titles?: ChatTitle[];
}
