// Traduce el User-Agent que Better Auth guarda en cada sesión a algo legible ("Chrome en Windows", celular o
// computadora) para la lista de sesiones. Sin librerías: alcanza con reconocer los navegadores y sistemas comunes;
// lo que no se reconoce queda en null y el front muestra el texto crudo o "Dispositivo desconocido".
export type DeviceType = "desktop" | "mobile" | "tablet";

export interface DeviceInfo {
  browser: string | null;
  os: string | null;
  deviceType: DeviceType | null;
}

// El orden importa: Edge y Opera también dicen "Chrome", y Chrome también dice "Safari".
const BROWSERS: [RegExp, string][] = [
  [/Edg(e|A|iOS)?\//, "Edge"],
  [/OPR\/|Opera/, "Opera"],
  [/SamsungBrowser\//, "Samsung Internet"],
  [/Firefox\/|FxiOS\//, "Firefox"],
  [/Chrome\/|CriOS\//, "Chrome"],
  [/Safari\//, "Safari"],
];

const SYSTEMS: [RegExp, string][] = [
  [/Windows NT/, "Windows"],
  [/iPhone/, "iOS"],
  [/iPad/, "iPadOS"],
  [/Android/, "Android"],
  [/CrOS/, "ChromeOS"],
  [/Mac OS X|Macintosh/, "macOS"],
  [/Linux/, "Linux"],
];

const firstMatch = (userAgent: string, rules: [RegExp, string][]): string | null =>
  rules.find(([pattern]) => pattern.test(userAgent))?.[1] ?? null;

export function describeUserAgent(userAgent: string | null | undefined): DeviceInfo {
  if (!userAgent) return { browser: null, os: null, deviceType: null };

  const os = firstMatch(userAgent, SYSTEMS);
  // Android sin "Mobile" es una tablet; iPad, también.
  const deviceType: DeviceType =
    /iPad|Tablet/.test(userAgent) || (os === "Android" && !/Mobile/.test(userAgent))
      ? "tablet"
      : /Mobi|iPhone|Android/.test(userAgent)
        ? "mobile"
        : "desktop";

  return { browser: firstMatch(userAgent, BROWSERS), os, deviceType: os ? deviceType : null };
}
