// Qué títulos nombró la respuesta (F8, DF43), para que el front muestre sus tarjetas. Se busca el nombre de cada
// título que devolvieron las tools dentro del texto: así nunca sale una tarjeta de algo que no está en la base.
import { FoundTitle, TitleCard } from "./tools.js";

// Solo letras y números separados por un espacio, sin tildes: no importan las mayúsculas, la puntuación ni los
// guiones o espacios "especiales" que a veces escribe el modelo.
const normalize = (text: string) =>
  ` ${text
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()} `;

// Las tarjetas de los títulos nombrados, en el orden en que aparecen.
export function mentionedTitles(reply: string, found: Iterable<FoundTitle>): TitleCard[] {
  let text = normalize(reply);
  // Primero los nombres más largos, y lo encontrado se tapa: "El Padrino Parte II" no cuenta además como "El Padrino".
  const candidates = [...found]
    .flatMap(({ card, names }) => names.map((name) => ({ card, needle: normalize(name) })))
    .filter(({ needle }) => needle.trim().length > 0)
    .sort((a, b) => b.needle.length - a.needle.length);

  const positions = new Map<string, { card: TitleCard; at: number }>();
  for (const { card, needle } of candidates) {
    let at = text.indexOf(needle);
    while (at !== -1) {
      const previous = positions.get(card.id);
      if (!previous || at < previous.at) positions.set(card.id, { card, at });
      // Se tapa lo que había entre los espacios de los bordes (mismo largo: las posiciones no se corren).
      text =
        text.slice(0, at + 1) + "#".repeat(needle.length - 2) + text.slice(at + needle.length - 1);
      at = text.indexOf(needle);
    }
  }
  return [...positions.values()].sort((a, b) => a.at - b.at).map(({ card }) => card);
}
