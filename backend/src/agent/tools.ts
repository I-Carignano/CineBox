// Las herramientas del asistente (F8, DF43): lo único que el modelo puede hacer, y todas son de LECTURA.
// Cada una tiene: la definición que ve el modelo (nombre, descripción y JSON Schema de sus argumentos), un schema de
// Zod que valida lo que manda de verdad y una función que llama a los services (nunca a Mongo directo).
// Seguridad: el usuario sale de `context.userId`, que viene de la sesión. Ninguna tool recibe un id de usuario; si el
// modelo mandara uno, Zod lo descarta.
import { isValidObjectId } from "mongoose";
import { z } from "zod";
import { ToolDefinition } from "../lib/groq.js";
import { TITLE_GENRES, TITLE_TYPES, TitleType } from "../schemas/title.schema.js";
import { listMyListDetails } from "../services/lists.service.js";
import { listMyRatings, getSummary } from "../services/ratings.service.js";
import { recommendFor } from "../services/recommendations.service.js";
import { getTasteProfile } from "../services/taste.service.js";
import { certificationLabel } from "../services/tmdb.mapper.js";
import { findSimilar, isClearlyLonger, isClearlyShorter } from "../services/similar.service.js";
import {
  findActiveTitlesByIds,
  findTitleById,
  findTitlesByNames,
  searchTitlesForAssistant,
  TitleLean,
} from "../services/titles.service.js";

const MAX_RESULTS = 10;
// Cuántos títulos de más se piden cuando después se descartan los nombrados por el usuario (DF68).
const EXTRA = 10;
// Cuántos títulos puede nombrar el usuario como punto de partida en titulos_parecidos.
const MAX_SEEDS = 8;

// ---- Contexto de un pedido ----

// La tarjeta que después muestra el front.
export interface TitleCard {
  id: string;
  title: string;
  year: number | null;
  type: TitleType;
  posterUrl: string | null;
}

export interface FoundTitle {
  card: TitleCard;
  names: string[]; // cómo se lo puede nombrar en la respuesta (título y título original)
  blocked: boolean; // ya mostrado o nombrado por el usuario (DF68): si el pedido recomienda, no puede salir como tarjeta
}

// Lo que hace falta de un título para saber si el usuario lo nombró.
export interface NameSource {
  title: string;
  originalTitle?: string;
  alternativeTitles?: string[];
}

export interface ToolContext {
  userId: string; // de la sesión
  found: Map<string, FoundTitle>; // títulos que devolvieron las tools en este pedido
  alreadyRecommended: string[]; // ids de lo que el asistente ya mostró en esta charla (DF68): no se repite
  // Regla dura de DF68: en una charla no se recomienda dos veces el mismo título ni uno que el usuario nombró.
  named: (title: NameSource) => boolean; // ¿lo nombró el usuario en algún mensaje de la charla? (DF68): no se recomienda
  recommending: boolean; // este pedido usó una herramienta que RECOMIENDA (titulos_parecidos, recomendar, buscar sin query)
  lookedUp: boolean; // este pedido consultó un título puntual o datos propios (detalle_titulo, buscar con query, mis_*)
}

const yearOf = (date?: Date | null) => (date ? new Date(date).getUTCFullYear() : null);

// Anota un título como "devuelto por una herramienta" (solo esos pueden salir como tarjeta).
function remember(
  context: ToolContext,
  title: {
    _id: unknown;
    title: string;
    originalTitle?: string;
    alternativeTitles?: string[];
    type: string;
    posterUrl?: string | null;
    releaseDate?: Date | null;
  },
): void {
  const id = String(title._id);
  context.found.set(id, {
    card: {
      id,
      title: title.title,
      year: yearOf(title.releaseDate),
      type: title.type as TitleType,
      posterUrl: title.posterUrl ?? null,
    },
    names: [title.title, ...(title.originalTitle ? [title.originalTitle] : [])],
    blocked: context.alreadyRecommended.includes(id) || context.named(title),
  });
}

// El tipo va en castellano en lo que lee el modelo (si no, escribe "movie"); como argumento acepta las dos formas.
const typeLabel = (type: string | undefined) =>
  type === "movie" ? "película" : type === "series" ? "serie" : type;

// Lo mínimo de un título para el modelo (menos tokens).
const seriesSize = (title: TitleLean) => {
  const seasons = title.seasons.filter((season) => season.number > 0);
  return {
    temporadas: seasons.length,
    episodios: seasons.reduce((total, season) => total + (season.episodeCount ?? 0), 0),
  };
};

// Cuánto dura un título para compararlo: películas, minutos; series, episodios en total. null si no hay dato.
const lengthOf = (title: TitleLean): number | null =>
  title.type === "series" ? seriesSize(title).episodios || null : (title.runtimeMinutes ?? null);

// Las palabras clave están en inglés: este aviso viaja junto a los resultados para que el modelo las traduzca al explicar.
const KEYWORDS_NOTE = "Palabras clave en inglés: traducilas al castellano.";

const brief = (title: TitleLean, withLength = false) => ({
  id: String(title._id),
  titulo: title.title,
  anio: yearOf(title.releaseDate),
  tipo: typeLabel(title.type),
  generos: title.genres,
  puntajeDe10: title.tmdbRating ?? null,
  // Clasificación por edad (DF63) con su formato ("+13", "PG-13", nunca "13"); si no tiene, el campo no viaja.
  clasificacion: certificationLabel(title.certification),
  // Largo (para "más corto" / "más largo", solo en titulos_parecidos): minutos (series: por episodio) y, en series,
  // temporadas y episodios.
  ...(withLength
    ? {
        duracionMinutos: title.runtimeMinutes || undefined,
        ...(title.type === "series" ? seriesSize(title) : {}),
      }
    : {}),
});

const truncate = (text: string | undefined, max: number) =>
  text && text.length > max ? `${text.slice(0, max)}…` : text;

// ---- Validación de argumentos ----

// El modelo escribe "Ciencia ficción" o "Película": se pasa a nuestros valores antes de validar.
const simplify = (value: unknown) =>
  typeof value === "string"
    ? value.trim().toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/\s+/g, "_")
    : value;

const TYPE_ALIASES: Record<string, TitleType> = {
  pelicula: "movie",
  peliculas: "movie",
  serie: "series",
  movies: "movie",
};

const tipo = z
  .preprocess(
    (value) => {
      const key = simplify(value);
      return typeof key === "string" ? (TYPE_ALIASES[key] ?? key) : key;
    },
    z.enum(TITLE_TYPES, { error: 'tipo tiene que ser "movie" o "series"' }),
  )
  .optional();
const genero = z
  .preprocess(
    simplify,
    z.enum(TITLE_GENRES, { error: `genero tiene que ser uno de: ${TITLE_GENRES.join(", ")}` }),
  )
  .optional();
// Nunca más de 10: si pide más, se recorta (así no se gasta una vuelta en rechazarlo).
const limite = z.coerce
  .number()
  .int()
  .min(1)
  .transform((value) => Math.min(value, MAX_RESULTS))
  .default(MAX_RESULTS);
const year = z.coerce.number().int().min(1880).max(2100).optional();
// "Más corto / más largo que lo nombrado" (DF63): lo resuelve el código, no el modelo.
const largo = z
  .preprocess(
    simplify,
    z.enum(["mas_corto", "mas_largo"], { error: 'largo tiene que ser "mas_corto" o "mas_largo"' }),
  )
  .optional();
// Edad máxima (DF63): "para chicos de 10 a 15" = 15. Los títulos sin clasificación no entran cuando se pide.
const edadMaxima = z.coerce.number().int().min(0).max(21).optional();
// El modelo a veces manda los títulos como un solo texto separado por comas.
const titulosNombrados = z.preprocess(
  (value) => (typeof value === "string" ? value.split(/[,;\n]/) : value),
  z
    .array(z.string({ error: "Cada título tiene que ser un texto" }).trim().min(1).max(200))
    .min(1, "Pasá al menos un título")
    .max(MAX_SEEDS, `Hasta ${MAX_SEEDS} títulos`),
);

// ---- JSON Schema que ve el modelo ----
// Groq valida los argumentos contra este schema en su servidor y corta el pedido si no cumplen: por eso es laxo
// (los opcionales aceptan null, sin enum ni máximos). La validación estricta la hace Zod acá.
const optional = (type: "string" | "integer", description: string) => ({
  type: [type, "null"],
  description,
});
const tipoParam = optional("string", '"movie" o "series"');
const limiteParam = { type: ["integer", "null"] }; // hasta 10; el prompt pide 5
const edadParam = optional("integer", "Edad máxima (15 = de 10 a 15)");

const largoParam = optional("string", '"mas_corto" o "mas_largo"');

const parameters = (properties: Record<string, unknown>, required: string[] = []) => ({
  type: "object",
  properties,
  ...(required.length > 0 ? { required } : {}),
});

// ---- Las herramientas ----

interface Tool {
  description: string;
  parameters: Record<string, unknown>;
  run: (args: unknown, context: ToolContext) => Promise<unknown>;
}

// Une el schema de Zod con su función, ya con los argumentos tipados.
function tool<T>(
  description: string,
  params: Record<string, unknown>,
  schema: z.ZodType<T>,
  run: (args: T, context: ToolContext) => Promise<unknown>,
): Tool {
  return {
    description,
    parameters: params,
    run: async (args, context) => {
      const result = schema.safeParse(args);
      if (!result.success)
        return {
          error: `Argumentos inválidos: ${result.error.issues.map((i) => i.message).join("; ")}`,
        };
      return run(result.data, context);
    },
  };
}

const TOOLS: Record<string, Tool> = {
  buscar_titulos: tool(
    "Busca en el catálogo por puntaje (0 a 10). Con query, un título puntual; sin texto, las mejores.",
    parameters({
      query: optional("string", "Parte del título (o el original); sin géneros"),
      genero: optional("string", TITLE_GENRES.join(", ")),
      tipo: tipoParam,
      anioDesde: { type: ["integer", "null"], description: "Desde" },
      anioHasta: { type: ["integer", "null"], description: "Hasta" },
      edadMaxima: edadParam,
      palabraClave: optional("string", 'Palabra clave EN INGLÉS ("time travel")'),
      director: optional("string", "Director"),
      limite: limiteParam,
    }),
    z.object({
      query: z.string().trim().min(1).max(100).optional(),
      genero,
      tipo,
      anioDesde: year,
      anioHasta: year,
      edadMaxima,
      palabraClave: z.string().trim().min(1).max(60).optional(),
      director: z.string().trim().min(1).max(80).optional(),
      limite,
    }),
    async (
      {
        query,
        genero: genre,
        tipo: type,
        anioDesde,
        anioHasta,
        edadMaxima: maxAge,
        palabraClave,
        director,
        limite: limit,
      },
      context,
    ) => {
      // Sin `query` es un listado para RECOMENDAR (DF68): solo lo estrenado, sin lo ya mostrado ni lo que el usuario
      // nombró, y se filtra ANTES de dárselo al modelo. Con `query` es buscar un título puntual y se devuelve tal cual.
      const recommending = query === undefined;
      const found = await searchTitlesForAssistant({
        query,
        genre,
        type,
        yearFrom: anioDesde,
        yearTo: anioHasta,
        maxAge,
        keyword: palabraClave,
        director,
        ...(recommending
          ? { excludeIds: context.alreadyRecommended, releasedOnly: true, limit: limit + EXTRA }
          : { limit }),
      });
      const total = found.total;
      const data = recommending
        ? found.data.filter((title) => !context.named(title)).slice(0, limit)
        : found.data;
      if (recommending) context.recommending = true;
      else context.lookedUp = true;
      data.forEach((title) => remember(context, title));
      return {
        total,
        ...(maxAge !== undefined
          ? {
              nota: 'Cada línea de la respuesta: "- Título (clasificacion): géneros, puntajeDe10/10". Sin descripciones ni opiniones.',
            }
          : {}),
        titulos: data.map((title) => brief(title)),
      };
    },
  ),

  detalle_titulo: tool(
    "Sinopsis, duración, dirección, elenco, plataformas y puntaje de comunidad de un título (id de otra herramienta).",
    parameters({ id: { type: "string" } }, ["id"]),
    z.object({
      id: z
        .string({ error: "Falta el id" })
        .trim()
        .refine(isValidObjectId, "El id no es válido: buscalo primero"),
    }),
    async ({ id }, context) => {
      context.lookedUp = true; // el usuario pregunta por un título concreto: no se filtra (DF68)
      const title = await findTitleById(id);
      if (!title) return { error: "No hay un título con ese id en el catálogo" };
      const community = await getSummary(id, null);
      remember(context, title);
      return {
        ...brief(title, true),
        tituloOriginal: title.originalTitle,
        sinopsis: truncate(title.overview, 600),
        palabrasClave: title.keywords?.slice(0, 15),
        notaPalabrasClave: KEYWORDS_NOTE,
        direccion: title.directors.slice(0, 3),
        elenco: title.cast.slice(0, 6).map((person) => person.name),
        plataformasAR: title.providersAR.map((provider) => provider.name),
        comunidad: { promedioDe5: community.average, puntajes: community.ratingsCount },
      };
    },
  ),

  mis_calificaciones: tool(
    "Calificaciones del usuario, las más recientes primero.",
    parameters({ tipo: tipoParam, limite: limiteParam }),
    z.object({ tipo, limite }),
    async ({ tipo: type, limite: limit }, context) => {
      context.lookedUp = true;
      const { data, meta } = await listMyRatings(context.userId, { page: 1, limit, type });
      const titles = await findActiveTitlesByIds(data.map((rating) => String(rating.titleId)));
      titles.forEach((title) => remember(context, title));
      return {
        total: meta.total,
        calificaciones: data.map((rating) => ({
          id: String(rating.titleId),
          titulo: rating.title?.title,
          tipo: typeLabel(rating.title?.type),
          temporada: rating.season ?? undefined,
          puntajeDe5: rating.score,
          vista: rating.watched,
          meGusta: rating.liked,
          paraVer: rating.watchlist,
          resena: truncate(rating.review, 200),
        })),
      };
    },
  ),

  mis_listas: tool(
    "Listas del usuario con sus títulos.",
    parameters({}),
    z.object({}),
    async (_args, context) => {
      context.lookedUp = true;
      const lists = await listMyListDetails(context.userId, MAX_RESULTS);
      return {
        listas: lists.map((list) => ({
          nombre: list.name,
          descripcion: truncate(list.description, 200),
          publica: list.isPublic,
          ocultaPorModeracion: list.active === false ? true : undefined,
          cantidad: list.itemsCount,
          titulos: list.items.slice(0, MAX_RESULTS).map(({ title }) => {
            remember(context, title);
            return { id: String(title._id), titulo: title.title, tipo: typeLabel(title.type) };
          }),
        })),
      };
    },
  ),

  titulos_parecidos: tool(
    "Parecidos a los títulos que NOMBRÓ el usuario, con motivos reales y los noEncontrados.",
    parameters(
      {
        titulos: { type: "array", items: { type: "string" }, description: `Hasta ${MAX_SEEDS}` },
        tipo: tipoParam,
        edadMaxima: edadParam,
        largo: largoParam,
        limite: limiteParam,
      },
      ["titulos"],
    ),
    z.object({ titulos: titulosNombrados, tipo, edadMaxima, largo, limite }),
    async ({ titulos, tipo: type, edadMaxima: maxAge, largo: compare, limite: limit }, context) => {
      context.recommending = true;
      const resolved = await findTitlesByNames(titulos);
      // Sin repetidos: "Nightcrawler" y "Primicia mortal" son el mismo título y no deben pesar doble.
      const seeds = resolved.filter(
        (title, index): title is TitleLean =>
          title !== null &&
          resolved.findIndex((other) => String(other?._id) === String(title._id)) === index,
      );
      const notFound = titulos.filter((_, index) => !resolved[index]);
      if (seeds.length === 0) {
        return {
          semillas: [],
          noEncontrados: notFound,
          titulos: [],
          aviso: "Ninguno de esos títulos está en CineBox.",
        };
      }
      const { seen } = await getTasteProfile(context.userId);
      // Con "más corto/largo" se compara contra el primer título nombrado y solo con los de su mismo tipo (y con dato).
      const reference = seeds[0];
      const referenceLength = lengthOf(reference);
      const comparing = compare !== undefined && referenceLength !== null;
      const found = await findSimilar({
        seeds: seeds.map((title) => ({ title })),
        type: comparing ? reference.type : type,
        maxAge,
        excludeIds: [...seen, ...context.alreadyRecommended],
        skip: context.named,
        limit: comparing ? 100 : limit,
      });
      const similar = comparing
        ? found
            .filter(({ title }) => {
              const length = lengthOf(title);
              return (
                length !== null &&
                (compare === "mas_corto"
                  ? isClearlyShorter(length, referenceLength)
                  : isClearlyLonger(length, referenceLength))
              );
            })
            .slice(0, limit)
        : found;
      similar.forEach(({ title }) => remember(context, title));
      // Se devuelven solo los que de verdad se parecen (hay un puntaje mínimo): pueden ser pocos o ninguno.
      const notes: string[] = [];
      if (similar.length === 0)
        notes.push(
          "No hay títulos parecidos en CineBox con esas condiciones: decile que no encontraste parecidos.",
        );
      else if (similar.length < 3)
        notes.push(
          `Solo hay ${similar.length} realmente parecido(s) en CineBox: ofrecé solo esos, decí que no encontraste más parecidos y no rellenes con otros.`,
        );
      if (notFound.length > 0)
        notes.push(
          `Estos títulos NO están en CineBox: ${notFound.join(", ")}. Decíselo al usuario en la respuesta.`,
        );
      return {
        ...(similar.length > 0 ? { notaPalabrasClave: KEYWORDS_NOTE } : {}),
        semillas: seeds.map((title) => ({
          titulo: title.title,
          duracionMinutos: title.runtimeMinutes || undefined,
          ...(title.type === "series" ? seriesSize(title) : {}),
        })),
        ...(compare !== undefined
          ? {
              comparacion: comparing
                ? `${compare === "mas_corto" ? "Como mucho el 70 % de" : "Al menos el 130 % de"} ${reference.title} (${reference.type === "series" ? `${referenceLength} episodios` : `${referenceLength} min`}); ya filtrados.`
                : `No hay dato de duración de ${reference.title}: no se pudo comparar.`,
            }
          : {}),
        noEncontrados: notFound,
        titulos: similar.map(({ title, reasons }) => ({ ...brief(title, true), motivos: reasons })),
        ...(notes.length > 0 ? { aviso: notes.join(" ") } : {}),
      };
    },
  ),

  recomendar: tool(
    "Recomienda no vistos parecidos a lo que el usuario calificó alto, marcó con Me gusta, quiere ver o tiene en sus listas (y no a lo que calificó mal), con motivos. Si no nombra títulos. Decí en qué se basa (basadoEn).",
    parameters({ tipo: tipoParam, edadMaxima: edadParam, limite: limiteParam }),
    z.object({ tipo, edadMaxima, limite }),
    async ({ tipo: type, edadMaxima: maxAge, limite: limit }, context) => {
      context.recommending = true;
      const { basedOn, titles, reasons } = await recommendFor(
        context.userId,
        type,
        limit,
        maxAge,
        context.alreadyRecommended,
        context.named,
      );
      titles.forEach((title) => remember(context, title));
      return {
        notaPalabrasClave: KEYWORDS_NOTE,
        basadoEn:
          basedOn.titles.length > 0
            ? { titulosBase: basedOn.titles, generos: basedOn.genres }
            : "Todavía no calificó alto, ni marcó Me gusta, ni guardó nada que sirva de base: son los mejor puntuados del catálogo que no vio.",
        titulos: titles.map((title) => ({
          ...brief(title),
          motivos: reasons.get(String(title._id)),
        })),
      };
    },
  ),
};

export const toolDefinitions: ToolDefinition[] = Object.entries(TOOLS).map(
  ([name, { description, parameters: params }]) => ({
    type: "function",
    function: { name, description, parameters: params },
  }),
);

// El modelo suele mandar null o "" en lo que no usa: es lo mismo que no mandarlo.
const withoutEmpty = (value: unknown): unknown =>
  value && typeof value === "object"
    ? Object.fromEntries(
        Object.entries(value).filter(([, field]) => field !== null && field !== ""),
      )
    : {};

// Ejecuta la herramienta que pidió el modelo y devuelve su resultado como texto (JSON). Los problemas esperables
// (herramienta inexistente, argumentos mal) vuelven como texto para que el modelo los corrija.
export async function runTool(
  name: string,
  rawArguments: string,
  context: ToolContext,
): Promise<string> {
  const selected = Object.hasOwn(TOOLS, name) ? TOOLS[name] : undefined;
  if (!selected) return JSON.stringify({ error: `No existe la herramienta ${name}` });

  let args: unknown;
  try {
    args = JSON.parse(rawArguments || "{}");
  } catch {
    return JSON.stringify({ error: "Los argumentos no son un JSON válido" });
  }
  return JSON.stringify(await selected.run(withoutEmpty(args), context));
}
