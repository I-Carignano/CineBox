// Formatos de visualización. La fecha viene en UTC (medianoche): se formatea en UTC para que no se corra un día.
export const formatDate = (iso: string): string =>
  new Date(iso).toLocaleDateString("es-AR", {
    timeZone: "UTC",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

export const formatYear = (iso: string): number => new Date(iso).getUTCFullYear();

// Fecha y hora de un momento real (ej.: deletedAt), en la hora local de quien mira: "26/11/2026, 10:42".
export const formatDateTime = (iso: string): string =>
  new Date(iso).toLocaleString("es-AR", { dateStyle: "short", timeStyle: "short" });

// Autor de una película: "@usuario" si tiene username; si no (GitHub/Google) su name; si no hay nada, "—".
export const formatAuthor = (
  author: { username: string | null; name: string | null } | undefined,
): string => {
  if (author?.username) return `@${author.username}`;
  return author?.name || "—";
};

// 136 -> "2 h 16 min", 120 -> "2 h", 45 -> "45 min"
export const formatDuration = (minutes: number): string => {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return `${rest} min`;
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
};

// Tiempo relativo en castellano: "hace 5 minutos", "ayer", "hace 3 días". Con menos de un minuto, "recién".
const RELATIVE_UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ["year", 365 * 24 * 60 * 60],
  ["month", 30 * 24 * 60 * 60],
  ["week", 7 * 24 * 60 * 60],
  ["day", 24 * 60 * 60],
  ["hour", 60 * 60],
  ["minute", 60],
];
const relativeFormat = new Intl.RelativeTimeFormat("es", { numeric: "auto" });

export const formatRelative = (iso: string, now: number = Date.now()): string => {
  const seconds = Math.round((new Date(iso).getTime() - now) / 1000);
  for (const [unit, size] of RELATIVE_UNITS) {
    if (Math.abs(seconds) >= size) return relativeFormat.format(Math.trunc(seconds / size), unit);
  }
  return "recién";
};
