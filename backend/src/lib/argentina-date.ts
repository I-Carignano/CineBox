// "Hoy" en Argentina (UTC-3, sin horario de verano). Las fechas de estreno se guardan como fecha de calendario en
// UTC (medianoche), así que para saber si algo ya se estrenó se compara por día, no por hora: "hoy" cuenta como
// estrenado hasta las 23:59 de Argentina, aunque en UTC ya sea mañana.
const ARGENTINA_TIMEZONE = "America/Argentina/Buenos_Aires";

// Medianoche UTC del día siguiente al de hoy en Argentina: una fecha de estreno es "hasta hoy" si es MENOR que esto.
// Ej.: a las 23:30 del 6/12 en Argentina (02:30 del 7/12 en UTC) devuelve 2026-12-07T00:00Z, y un estreno del 6/12
// (guardado como 2026-12-06T00:00Z) entra; uno del 7/12, no.
export function startOfTomorrowArgentina(now: Date = new Date()): Date {
  // "en-CA" formatea como AAAA-MM-DD.
  const [year, month, day] = new Intl.DateTimeFormat("en-CA", { timeZone: ARGENTINA_TIMEZONE })
    .format(now)
    .split("-")
    .map(Number);
  return new Date(Date.UTC(year, month - 1, day + 1));
}
