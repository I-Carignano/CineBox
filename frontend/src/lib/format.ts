// Formatos de visualización. TODAS las fechas de la app salen de acá, con Intl y la región es-AR (día/mes/año).
// Las fechas "de calendario" (estreno, "la vi el...") vienen en UTC (medianoche): se formatean en UTC para que
// no se corran un día. Los momentos reales (baja, alta, sesión) se formatean en la hora local de quien mira.
export const LOCALE = "es-AR";

// Para leer en una frase: "31 de marzo de 1999".
export const formatDate = (iso: string): string =>
  new Date(iso).toLocaleDateString(LOCALE, {
    timeZone: "UTC",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

// Numérica y siempre con ceros: "31/03/1999". Es lo que muestra y acepta el DateInput. Acepta "1999-03-31" o un ISO
// completo.
export const formatDateShort = (iso: string): string =>
  new Date(iso).toLocaleDateString(LOCALE, {
    timeZone: "UTC",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });

// "noviembre de 2026": desde cuándo es miembro. Es un momento real (no una fecha de calendario): va en la hora local.
export const formatMonthYear = (iso: string): string =>
  new Date(iso).toLocaleDateString(LOCALE, { month: "long", year: "numeric" });

export const formatYear = (iso: string): number => new Date(iso).getUTCFullYear();

// Fecha y hora de un momento real (ej.: deletedAt), en la hora local de quien mira, de 24 horas y con ceros:
// "02/12/2026, 10:42".
export const formatDateTime = (iso: string): string =>
  new Date(iso).toLocaleString(LOCALE, {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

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
const relativeFormat = new Intl.RelativeTimeFormat(LOCALE, { numeric: "auto" });

export const formatRelative = (iso: string, now: number = Date.now()): string => {
  const seconds = Math.round((new Date(iso).getTime() - now) / 1000);
  for (const [unit, size] of RELATIVE_UNITS) {
    if (Math.abs(seconds) >= size) return relativeFormat.format(Math.trunc(seconds / size), unit);
  }
  return "recién";
};
