// Nombres de títulos para compararlos (DF68): sin tildes, sin mayúsculas, sin puntuación y sin el artículo de adelante,
// así "El Zodiaco", "Zodíaco" y "zodiac" se pueden poner en la misma bolsa y "Se7en: Los Siete" no cambia por los dos puntos.
const LEADING_ARTICLE = /^(el|la|los|las|un|una|the)\s+/i;

// "El origen" → "origen" (si el nombre es solo un artículo, queda como estaba).
export const withoutLeadingArticle = (name: string): string =>
  name.trim().replace(LEADING_ARTICLE, "") || name.trim();

export const foldName = (name: string): string =>
  withoutLeadingArticle(name)
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
