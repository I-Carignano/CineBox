// La grilla única de /buscar (DF49): junta lo que ya está en CineBox con lo de afuera.
// Orden: primero lo de CineBox y después lo demás, en el orden en que llega de afuera. Un título que está en las dos
// listas (mismo tipo e id externo) sale una sola vez, en la parte de CineBox.
// Estabilidad: al abrir uno de afuera se importa y pasaría a ser "de CineBox"; por eso se anota (store/search) y no
// sube: se queda en el lugar donde se lo vio.
import type { Title, TmdbSearchResult } from "../types/title";
import type { TitleType } from "./titles";

// Cuántos de CineBox se muestran. Se piden de más (el máximo de la API) para que los anotados, que se apartan, no
// dejen lugares vacíos ni empujen afuera a otro.
export const LOCAL_SHOWN = 12;
export const LOCAL_FETCH = 50;

// Lo que necesita una tarjeta de la grilla, venga de donde venga.
export interface SearchItem {
  key: string; // tipo + id externo (o el id local en las altas manuales)
  type: TitleType;
  tmdbId: number | null;
  title: string;
  releaseDate: string | null;
  posterUrl: string | null;
  tmdbRating: number | null;
  localId: string | null; // null: todavía hay que traerlo al catálogo
}

// Identifica una búsqueda: el mismo texto (sin importar mayúsculas) y el mismo tipo.
export const toSearchId = (q: string, type: TitleType | undefined): string =>
  `${q.toLowerCase()}|${type ?? "all"}`;

const localItem = (title: Title): SearchItem => ({
  key: title.tmdbId === null ? `local-${title._id}` : `${title.type}-${title.tmdbId}`,
  type: title.type,
  tmdbId: title.tmdbId,
  title: title.title,
  releaseDate: title.releaseDate ?? null,
  posterUrl: title.posterUrl ?? null,
  tmdbRating: title.tmdbRating ?? null,
  localId: title._id,
});

const externalItem = (result: TmdbSearchResult): SearchItem => ({
  ...result,
  key: `${result.type}-${result.tmdbId}`,
});

interface MergeInput {
  // undefined = esa fuente todavía no respondió o falló
  local: Title[] | undefined;
  external: TmdbSearchResult[] | undefined;
  // Claves de los títulos abiertos desde esta búsqueda
  opened: string[];
  page: number;
}

export const mergeResults = ({ local, external, opened, page }: MergeInput): SearchItem[] => {
  // Sin la lista de afuera no hay otro lugar donde mostrar los anotados: no se aparta ninguno.
  const aside = new Set(external ? opened : []);
  const own = (local ?? [])
    .map(localItem)
    .filter((item) => !aside.has(item.key))
    .slice(0, LOCAL_SHOWN);

  // Fuera lo que ya está en la parte de CineBox (y algún repetido que venga de afuera).
  const seen = new Set(own.map((item) => item.key));
  const rest: SearchItem[] = [];
  for (const item of (external ?? []).map(externalItem)) {
    if (!seen.has(item.key)) rest.push(item);
    seen.add(item.key);
  }

  // Lo de CineBox va solo en la primera página: las siguientes son las de afuera.
  return page === 1 ? [...own, ...rest] : rest;
};
