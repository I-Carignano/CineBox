// Fechas del DateInput (dd/mm/aaaa): máscara al escribir, texto <-> ISO (AAAA-MM-DD, lo que viaja a la API) y
// <-> Date local (lo que usa el calendario). Sin zonas horarias: una fecha de calendario es solo día, mes y año.
import { formatDateShort } from "./format";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
export const MIN_YEAR = 1888; // año de la primera película; antes no tiene sentido para este catálogo

// Mientras se escribe: solo dígitos con las barras puestas solas ("1203" -> "12/03"). Si se escribe o pega con
// separadores ("3/1/1999", "3-1-1999", "3.1.1999"), cada grupo se completa a 2 dígitos al pasar al siguiente.
export function maskDate(raw: string): string {
  const groups = raw.split(/\D+/);
  // Separadores bien armados (día y mes de hasta 2 dígitos, año de hasta 4). Si un grupo se pasa (ej.: "31/031",
  // que es lo que queda al seguir escribiendo después de una barra puesta sola), los dígitos fluyen al siguiente.
  const separated =
    groups.length > 1 &&
    groups.length <= 3 &&
    groups[0].length >= 1 &&
    groups[0].length <= 2 &&
    groups[1].length <= 2 &&
    (groups[2]?.length ?? 0) <= 4;
  if (separated) {
    const day = groups[0].length === 1 ? `0${groups[0]}` : groups[0].slice(0, 2);
    const month = groups.length > 2 && groups[1].length === 1 ? `0${groups[1]}` : groups[1];
    return groups.length > 2 ? `${day}/${month}/${groups[2]}` : `${day}/${month}`;
  }
  const digits = raw.replace(/\D/g, "").slice(0, 8);
  let out = digits.slice(0, 2);
  if (digits.length > 2) out += `/${digits.slice(2, 4)}`;
  if (digits.length > 4) out += `/${digits.slice(4, 8)}`;
  return out;
}

// De "AAAA-MM-DD" a Date local (mediodía no hace falta: se usa solo día, mes y año). null si no es una fecha real.
export function isoToDate(iso: string): Date | null {
  if (!ISO_DATE.test(iso)) return null;
  const [year, month, day] = iso.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  const real =
    date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
  return real ? date : null;
}

const pad = (value: number, size = 2) => String(value).padStart(size, "0");

export const dateToIso = (date: Date): string =>
  `${pad(date.getFullYear(), 4)}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

// De "31/03/1999" a ISO. null si está incompleta, si no existe ese día (31/02) o si el año es absurdo.
export function textToIso(text: string): string | null {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text);
  if (!match) return null;
  const [, day, month, year] = match;
  if (Number(year) < MIN_YEAR) return null;
  const iso = `${year}-${month}-${day}`;
  return isoToDate(iso) ? iso : null;
}

// Del valor del formulario al texto del input: un ISO se muestra "dd/mm/aaaa"; lo demás (vacío o lo que se
// está escribiendo) queda como está.
export const valueToText = (value: string): string =>
  isoToDate(value) ? formatDateShort(value) : value;
