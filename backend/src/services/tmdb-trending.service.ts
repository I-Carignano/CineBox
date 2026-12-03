// Tendencias de TMDB para el carrusel grande del inicio (F9, DF46). Devuelve ids de NUESTROS títulos en el orden de
// TMDB: lo que no está en el catálogo se importa con la carga bajo demanda, así cada tarjeta lleva a un detalle.
//
// Caché en memoria por window + type, 1 hora. Por qué: el inicio es la página más visitada y TMDB cambia estas
// listas pocas veces al día; sin caché, cada visita haría llamadas a TMDB (hasta 20 importaciones la primera vez),
// sería más lenta y nos podrían limitar. Se guardan solo los ids: los títulos se leen de la base en cada pedido, así
// una baja o un cambio del admin se ve al instante. Alcanza con memoria porque hay una sola instancia del backend; al
// reiniciar se vuelve a pedir.
import { setTimeout as sleep } from "node:timers/promises";
import * as tmdb from "./tmdb.client.js";
import { getOrImportTitle, itemType } from "./tmdb.service.js";
import type { TitleType } from "../schemas/title.schema.js";

export type TrendingWindow = "day" | "week";

const SIZE = 20;
const CACHE_MS = 60 * 60 * 1000;
// Si TMDB falló (del todo o en algún título) se reintenta al minuto: ni una hora con el respaldo puesto, ni una
// llamada a TMDB por cada visita mientras está caído.
const RETRY_MS = 60 * 1000;
// Cuánto espera un visitante. Si TMDB tarda más, se responde el respaldo y la carga sigue para el próximo.
const WAIT_MS = 8000;

interface Entry {
  ids: Promise<string[]>; // la promesa y no el resultado: los pedidos simultáneos comparten una sola carga
  expiresAt: number;
}

const cache = new Map<string, Entry>();

const reason = (error: unknown) => (error instanceof Error ? error.message : String(error));

// Hasta 20 (tipo, tmdbId) sin repetir. En "all" se descartan las personas; si por eso faltan, se pide la página 2.
async function trendingRefs(window: TrendingWindow, type: TitleType | "all") {
  const kind = type === "series" ? "tv" : type;
  const refs = new Map<string, { type: TitleType; tmdbId: number }>();

  for (let page = 1; page <= 2 && refs.size < SIZE; page++) {
    const { results, total_pages } = await tmdb.getTrending(kind, window, page);
    for (const item of results) {
      const found = itemType(item, type);
      if (found && !item.adult) refs.set(`${found}:${item.id}`, { type: found, tmdbId: item.id });
    }
    if (page >= total_pages) break;
  }
  return [...refs.values()].slice(0, SIZE);
}

// complete = false si algún título falló por algo pasajero (no por no existir en TMDB).
async function fetchIds(window: TrendingWindow, type: TitleType | "all") {
  const refs = await trendingRefs(window, type);
  let complete = true;

  // Todos a la vez: el cliente de TMDB ya limita a 4 requests en paralelo. Promise.all conserva el orden.
  const ids = await Promise.all(
    refs.map(async (ref) => {
      try {
        return String((await getOrImportTitle(ref.type, ref.tmdbId)).title._id);
      } catch (error) {
        if (!(error instanceof tmdb.TmdbError && error.status === 404)) complete = false;
        console.error(`[tmdb] tendencias: no se pudo cargar ${ref.type} ${ref.tmdbId}: ${reason(error)}`);
        return null;
      }
    })
  );
  return { ids: ids.filter((id): id is string => id !== null), complete };
}

// La carga cacheada. Nunca rechaza: si TMDB falla, queda [].
function loadIds(window: TrendingWindow, type: TitleType | "all"): Promise<string[]> {
  const key = `${window}:${type}`;
  const cached = cache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.ids;

  const entry: Entry = { ids: Promise.resolve([]), expiresAt: Infinity }; // no vence mientras carga
  entry.ids = fetchIds(window, type).then(
    ({ ids, complete }) => {
      entry.expiresAt = Date.now() + (complete && ids.length > 0 ? CACHE_MS : RETRY_MS);
      return ids;
    },
    (error: unknown) => {
      entry.expiresAt = Date.now() + RETRY_MS;
      console.error(`[tmdb] no se pudieron leer las tendencias (${key}): ${reason(error)}`);
      return [];
    }
  );
  cache.set(key, entry);
  return entry.ids;
}

// [] = TMDB no está disponible (falló o no llegó a tiempo).
export function getTmdbTrendingIds(window: TrendingWindow, type: TitleType | "all"): Promise<string[]> {
  return Promise.race([loadIds(window, type), sleep(WAIT_MS, [] as string[], { ref: false })]);
}
