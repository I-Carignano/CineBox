// Lo común a las listas de TMDB que muestra el inicio (F9, DF46 y DF47): pasar (tipo, tmdbId) a ids de NUESTROS
// títulos (lo que no está en el catálogo se importa con la carga bajo demanda, así cada tarjeta lleva a un detalle)
// y guardar esos ids en memoria.
//
// Caché en memoria por clave, 1 hora. Por qué: el inicio es la página más visitada y TMDB cambia estas listas pocas
// veces al día; sin caché, cada visita haría llamadas a TMDB (hasta 20 importaciones la primera vez), sería más lenta
// y nos podrían limitar. Se guardan solo los ids: los títulos se leen de la base en cada pedido, así una baja o un
// cambio del admin se ve al instante. Alcanza con memoria porque hay una sola instancia del backend; al reiniciar se
// vuelve a pedir.
import { setTimeout as sleep } from "node:timers/promises";
import { TmdbError } from "./tmdb.client.js";
import { getOrImportTitle } from "./tmdb.service.js";
import type { TitleType } from "../schemas/title.schema.js";

const CACHE_MS = 60 * 60 * 1000;
// Si TMDB falló (del todo o en algún título) se reintenta al minuto: ni una hora con el respaldo puesto, ni una
// llamada a TMDB por cada visita mientras está caído.
const RETRY_MS = 60 * 1000;
// Cuánto espera un visitante. Si TMDB tarda más, se responde el respaldo y la carga sigue para el próximo.
const WAIT_MS = 8000;

export interface TmdbRef {
  type: TitleType;
  tmdbId: number;
}

// complete = false si algún título falló por algo pasajero (no por no existir en TMDB).
export interface LoadedIds {
  ids: string[];
  complete: boolean;
}

interface Entry {
  ids: Promise<string[]>; // la promesa y no el resultado: los pedidos simultáneos comparten una sola carga
  expiresAt: number;
}

const cache = new Map<string, Entry>();

const reason = (error: unknown) => (error instanceof Error ? error.message : String(error));

export async function importRefs(refs: TmdbRef[]): Promise<LoadedIds> {
  let complete = true;

  // Todos a la vez: el cliente de TMDB ya limita a 4 requests en paralelo. Promise.all conserva el orden.
  const ids = await Promise.all(
    refs.map(async (ref) => {
      try {
        return String((await getOrImportTitle(ref.type, ref.tmdbId)).title._id);
      } catch (error) {
        if (!(error instanceof TmdbError && error.status === 404)) complete = false;
        console.error(
          `[tmdb] inicio: no se pudo cargar ${ref.type} ${ref.tmdbId}: ${reason(error)}`,
        );
        return null;
      }
    }),
  );
  return { ids: ids.filter((id): id is string => id !== null), complete };
}

// La carga cacheada. Nunca rechaza: si TMDB falla, queda [].
function loadIds(key: string, load: () => Promise<LoadedIds>): Promise<string[]> {
  const cached = cache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.ids;

  const entry: Entry = { ids: Promise.resolve([]), expiresAt: Infinity }; // no vence mientras carga
  entry.ids = load().then(
    ({ ids, complete }) => {
      entry.expiresAt = Date.now() + (complete && ids.length > 0 ? CACHE_MS : RETRY_MS);
      return ids;
    },
    (error: unknown) => {
      entry.expiresAt = Date.now() + RETRY_MS;
      console.error(`[tmdb] no se pudo leer la lista del inicio (${key}): ${reason(error)}`);
      return [];
    },
  );
  cache.set(key, entry);
  return entry.ids;
}

// [] = TMDB no está disponible (falló o no llegó a tiempo).
export function getCachedIds(key: string, load: () => Promise<LoadedIds>): Promise<string[]> {
  return Promise.race([loadIds(key, load), sleep(WAIT_MS, [] as string[], { ref: false })]);
}
