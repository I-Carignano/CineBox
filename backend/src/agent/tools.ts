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
import { findActiveTitlesByIds, findTitleById, listTitles, TitleLean } from "../services/titles.service.js";

const MAX_RESULTS = 10;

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
}

export interface ToolContext {
  userId: string; // de la sesión
  found: Map<string, FoundTitle>; // títulos que devolvieron las tools en este pedido
}

const yearOf = (date?: Date | null) => (date ? new Date(date).getUTCFullYear() : null);

// Anota un título como "devuelto por una herramienta" (solo esos pueden salir como tarjeta).
function remember(
  context: ToolContext,
  title: { _id: unknown; title: string; originalTitle?: string; type: string; posterUrl?: string | null; releaseDate?: Date | null }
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
  });
}

// El tipo va en castellano en lo que lee el modelo (si no, escribe "movie"); como argumento acepta las dos formas.
const typeLabel = (type: string | undefined) => (type === "movie" ? "película" : type === "series" ? "serie" : type);

// Lo mínimo de un título para el modelo (menos tokens).
const brief = (title: TitleLean) => ({
  id: String(title._id),
  titulo: title.title,
  anio: yearOf(title.releaseDate),
  tipo: typeLabel(title.type),
  generos: title.genres,
  puntajeDe10: title.tmdbRating ?? null,
});

const truncate = (text: string | undefined, max: number) =>
  text && text.length > max ? `${text.slice(0, max)}…` : text;

// ---- Validación de argumentos ----

// El modelo escribe "Ciencia ficción" o "Película": se pasa a nuestros valores antes de validar.
const simplify = (value: unknown) =>
  typeof value === "string"
    ? value.trim().toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/\s+/g, "_")
    : value;

const TYPE_ALIASES: Record<string, TitleType> = { pelicula: "movie", peliculas: "movie", serie: "series", movies: "movie" };

const tipo = z
  .preprocess((value) => {
    const key = simplify(value);
    return typeof key === "string" ? (TYPE_ALIASES[key] ?? key) : key;
  }, z.enum(TITLE_TYPES, { error: 'tipo tiene que ser "movie" o "series"' }))
  .optional();
const genero = z
  .preprocess(simplify, z.enum(TITLE_GENRES, { error: `genero tiene que ser uno de: ${TITLE_GENRES.join(", ")}` }))
  .optional();
// Nunca más de 10: si pide más, se recorta (así no se gasta una vuelta en rechazarlo).
const limite = z.coerce
  .number()
  .int()
  .min(1)
  .transform((value) => Math.min(value, MAX_RESULTS))
  .default(MAX_RESULTS);
const year = z.coerce.number().int().min(1880).max(2100).optional();

// ---- JSON Schema que ve el modelo ----
// Groq valida los argumentos contra este schema en su servidor y corta el pedido si no cumplen: por eso es laxo
// (los opcionales aceptan null, sin enum ni máximos). La validación estricta la hace Zod acá.
const optional = (type: "string" | "integer", description: string) => ({ type: [type, "null"], description });
const tipoParam = optional(
  "string",
  '"movie" (película) o "series" (serie). Solo si el usuario pidió uno de los dos; si no, null para traer ambos'
);
const limiteParam = optional("integer", `Cuántos resultados, hasta ${MAX_RESULTS}`);

const parameters = (properties: Record<string, unknown>, required: string[] = []) => ({
  type: "object",
  properties,
  required,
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
  run: (args: T, context: ToolContext) => Promise<unknown>
): Tool {
  return {
    description,
    parameters: params,
    run: async (args, context) => {
      const result = schema.safeParse(args);
      if (!result.success) return { error: `Argumentos inválidos: ${result.error.issues.map((i) => i.message).join("; ")}` };
      return run(result.data, context);
    },
  };
}

const TOOLS: Record<string, Tool> = {
  buscar_titulos: tool(
    "Busca películas y series en el catálogo de CineBox, ordenadas por puntaje (de 0 a 10). Sin filtros devuelve las mejor puntuadas.",
    parameters({
      query: optional("string", "Texto del título (o parte). No poner géneros acá"),
      genero: optional("string", `Uno de: ${TITLE_GENRES.join(", ")}`),
      tipo: tipoParam,
      anioDesde: optional("integer", "Año de estreno mínimo"),
      anioHasta: optional("integer", "Año de estreno máximo"),
      limite: limiteParam,
    }),
    z.object({ query: z.string().trim().min(1).max(100).optional(), genero, tipo, anioDesde: year, anioHasta: year, limite }),
    async ({ query, genero: genre, tipo: type, anioDesde, anioHasta, limite: limit }, context) => {
      const { data, meta } = await listTitles({
        page: 1,
        limit,
        search: query,
        genre: genre && [genre],
        type,
        yearFrom: anioDesde,
        yearTo: anioHasta,
        sortBy: "tmdbRating",
        sortOrder: "desc",
      });
      data.forEach((title) => remember(context, title));
      return { total: meta.total, titulos: data.map(brief) };
    }
  ),

  detalle_titulo: tool(
    "Datos completos de un título (sinopsis, duración, dirección, elenco, temporadas, plataformas en Argentina y puntaje de la comunidad). El id sale de otra herramienta.",
    parameters({ id: { type: "string", description: "Id del título" } }, ["id"]),
    z.object({ id: z.string({ error: "Falta el id" }).trim().refine(isValidObjectId, "El id no es válido: buscalo primero") }),
    async ({ id }, context) => {
      const title = await findTitleById(id);
      if (!title) return { error: "No hay un título con ese id en el catálogo" };
      const community = await getSummary(id, null);
      remember(context, title);
      return {
        ...brief(title),
        tituloOriginal: title.originalTitle,
        sinopsis: truncate(title.overview, 600),
        duracionMinutos: title.runtimeMinutes,
        direccion: title.directors.slice(0, 3),
        elenco: title.cast.slice(0, 6).map((person) => person.name),
        temporadas: title.type === "series" ? title.seasons.filter((season) => season.number > 0).length : undefined,
        plataformasAR: title.providersAR.map((provider) => provider.name),
        comunidad: { promedioDe5: community.average, puntajes: community.ratingsCount },
      };
    }
  ),

  mis_calificaciones: tool(
    "Las calificaciones del usuario que está hablando (de la más reciente a la más vieja): puntaje de 0,5 a 5, si la vio, si le gustó, si la tiene para ver y su reseña.",
    parameters({ tipo: tipoParam, limite: limiteParam }),
    z.object({ tipo, limite }),
    async ({ tipo: type, limite: limit }, context) => {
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
    }
  ),

  mis_listas: tool(
    "Las listas del usuario que está hablando (públicas y privadas), con los títulos de cada una.",
    parameters({}),
    z.object({}),
    async (_args, context) => {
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
    }
  ),

  recomendar: tool(
    "Recomienda títulos del catálogo que el usuario todavía no vio, según los géneros de lo que calificó alto (4 estrellas o más). Usala cuando pida una recomendación. Al contestar, empezá diciendo en una frase en qué se basa (campo basadoEn).",
    parameters({ tipo: tipoParam, limite: limiteParam }),
    z.object({ tipo, limite }),
    async ({ tipo: type, limite: limit }, context) => {
      const { basedOn, titles } = await recommendFor(context.userId, type, limit);
      titles.forEach((title) => remember(context, title));
      return {
        basadoEn:
          basedOn.titles.length > 0
            ? { calificoAlto: basedOn.titles, generos: basedOn.genres }
            : "Todavía no calificó nada con 4 estrellas o más: son los mejor puntuados del catálogo que no vio.",
        titulos: titles.map(brief),
      };
    }
  ),
};

export const toolDefinitions: ToolDefinition[] = Object.entries(TOOLS).map(([name, { description, parameters: params }]) => ({
  type: "function",
  function: { name, description, parameters: params },
}));

// El modelo suele mandar null o "" en lo que no usa: es lo mismo que no mandarlo.
const withoutEmpty = (value: unknown): unknown =>
  value && typeof value === "object"
    ? Object.fromEntries(Object.entries(value).filter(([, field]) => field !== null && field !== ""))
    : {};

// Ejecuta la herramienta que pidió el modelo y devuelve su resultado como texto (JSON). Los problemas esperables
// (herramienta inexistente, argumentos mal) vuelven como texto para que el modelo los corrija.
export async function runTool(name: string, rawArguments: string, context: ToolContext): Promise<string> {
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
