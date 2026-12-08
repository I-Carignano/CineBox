// Schemas de Zod de títulos (películas y series): crear, editar, filtros del listado y baja.
// Mensajes en español (locale `es` de Zod, configurado en cada schema por si este archivo
// se importa primero). strictObject y sin .default() en crear / editar.
import { z } from "zod";

z.config(z.locales.es());

export const TITLE_TYPES = ["movie", "series"] as const;
export type TitleType = (typeof TITLE_TYPES)[number];

export const TITLE_SOURCES = ["tmdb", "manual"] as const;
export type TitleSource = (typeof TITLE_SOURCES)[number];

// Nuestra lista de géneros (PLAN §1.1: "normalizados a nuestra lista"). Incluye los 11 de películas del TP2,
// así la migración copia el género tal cual, más los que trae TMDB y no teníamos (se mapean en el PR del import).
export const TITLE_GENRES = [
  "accion",
  "animacion",
  "aventura",
  "belico",
  "ciencia_ficcion",
  "comedia",
  "crimen",
  "documental",
  "drama",
  "familia",
  "fantasia",
  "historia",
  "infantil",
  "misterio",
  "musica",
  "reality",
  "romance",
  "suspenso",
  "terror",
  "western",
] as const;
export type TitleGenre = (typeof TITLE_GENRES)[number];

// Orden "viejo" del listado (?sortBy=&sortOrder=): lo usan el catálogo, el panel de admin y la búsqueda.
export const TITLE_SORT_FIELDS = ["createdAt", "title", "releaseDate", "tmdbRating"] as const;

// Orden de Descubrir (?sort=, DF56): por popularidad, por puntaje, por estreno (el más nuevo primero) o A-Z.
export const TITLE_SORTS = ["popular", "puntaje", "recientes", "titulo"] as const;
export type TitleSort = (typeof TITLE_SORTS)[number];

// Tope del listado (DF56). Los años van de la primera película de la historia a un futuro lejano.
export const TITLES_LIMIT_DEFAULT = 24;
export const TITLES_LIMIT_MAX = 60;
const YEAR_MIN = 1888;
const YEAR_MAX = 2100;

// Estado de baja lógica para el listado, igual que en películas (DF27). Solo lo puede pedir un admin; sin él, "activas".
export const TITLE_STATUSES = ["activas", "inactivas", "todas"] as const;
export type TitleStatus = (typeof TITLE_STATUSES)[number];

// Mensaje de tipo: "falta" si no vino el campo, "tiene que ser <tipo>" si vino otra cosa.
const typeError =
  (label: string, kind: string, required = "obligatorio") =>
  (issue: { input?: unknown }) =>
    issue.input === undefined ? `${label} es ${required}` : `${label} tiene que ser ${kind}`;

// Mensaje para un campo que el schema no conoce (ej.: createdBy, active). undefined = mensaje por defecto.
const unknownFieldError = (issue: { code: string; keys?: string[] }) =>
  issue.code === "unrecognized_keys"
    ? `Campo no permitido: ${(issue.keys ?? []).join(", ")}`
    : undefined;

const isoDate = (label: string) =>
  z.iso.date({ error: typeError(label, "una fecha AAAA-MM-DD", "obligatoria") });

const castMemberSchema = z.strictObject(
  {
    name: z
      .string({ error: typeError("El nombre del actor", "texto") })
      .trim()
      .min(1)
      .max(100),
    character: z.string().trim().max(150).optional(),
    // Foto de TMDB; null = sin foto.
    profileUrl: z.url("La URL de la foto del actor no es válida").nullable().optional(),
  },
  { error: unknownFieldError },
);

const seasonSchema = z.strictObject(
  {
    number: z
      .number({ error: typeError("El número de temporada", "un número") })
      .int("El número de temporada tiene que ser entero")
      .min(0, "El número de temporada no puede ser negativo"),
    name: z.string().trim().max(150).optional(),
    episodeCount: z.number().int("La cantidad de episodios tiene que ser entera").min(0).optional(),
    airDate: isoDate("La fecha de la temporada").optional(),
  },
  { error: unknownFieldError },
);

const providerSchema = z.strictObject(
  {
    name: z
      .string({ error: typeError("El nombre de la plataforma", "texto") })
      .trim()
      .min(1)
      .max(100),
    logoUrl: z.url("La URL del logo no es válida").optional(),
    // Id de la plataforma en TMDB (DF74). Lo trae el import; se acepta para que un PUT lo pueda reenviar tal cual.
    providerId: z
      .number({ error: typeError("El id de la plataforma", "número") })
      .int()
      .min(1)
      .optional(),
  },
  { error: unknownFieldError },
);

// Campos del body. active, deletedAt y createdBy NO están: los maneja el servidor (strictObject → 400).
// Tampoco existe `available` (el "disponible" del Movie viejo): todos los títulos son del catálogo para calificar.
const titleFields = z.strictObject(
  {
    type: z.enum(TITLE_TYPES, {
      error: 'El tipo es obligatorio y tiene que ser "movie" o "series"',
    }),
    title: z
      .string({ error: typeError("El título", "texto") })
      .trim()
      .min(1, "El título es obligatorio")
      .max(200, "El título admite hasta 200 caracteres"),
    originalTitle: z
      .string()
      .trim()
      .max(200, "El título original admite hasta 200 caracteres")
      .optional(),
    overview: z.string().trim().max(5000, "La sinopsis admite hasta 5000 caracteres").optional(),
    releaseDate: isoDate("La fecha de estreno").optional(),
    runtimeMinutes: z
      .number({ error: typeError("La duración", "un número", "obligatoria") })
      .int("La duración tiene que ser un número entero")
      .min(1, "La duración mínima es 1 minuto")
      .max(1000, "La duración máxima es 1000 minutos")
      .optional(),
    genres: z
      .array(z.enum(TITLE_GENRES, { error: "Hay un género que no está en la lista" }), {
        error: "Los géneros tienen que ser una lista",
      })
      .max(10, "Se admiten hasta 10 géneros")
      .optional(),
    directors: z
      .array(z.string().trim().min(1).max(100), {
        error: "Los directores tienen que ser una lista de textos",
      })
      .max(20, "Se admiten hasta 20 directores")
      .optional(),
    cast: z
      .array(castMemberSchema, { error: "El elenco tiene que ser una lista" })
      .max(20, "Se admiten hasta 20 actores")
      .optional(),
    posterUrl: z.url("La URL del póster no es válida").optional(),
    backdropUrl: z.url("La URL del fondo no es válida").optional(),
    // null = alta manual (sin TMDB).
    tmdbId: z
      .number({ error: "El id externo tiene que ser un número" })
      .int("El id externo tiene que ser entero")
      .positive("El id externo tiene que ser positivo")
      .nullable()
      .optional(),
    tmdbRating: z
      .number({ error: "El puntaje tiene que ser un número" })
      .min(0, "El puntaje mínimo es 0")
      .max(10, "El puntaje máximo es 10")
      .optional(),
    seasons: z
      .array(seasonSchema, { error: "Las temporadas tienen que ser una lista" })
      .max(100, "Se admiten hasta 100 temporadas")
      .optional(),
    providersAR: z
      .array(providerSchema, { error: "Las plataformas tienen que ser una lista" })
      .max(30, "Se admiten hasta 30 plataformas")
      .optional(),
    // Página "dónde ver" de TMDB para Argentina (DF74). Solo https; lo trae el import y el PUT lo puede reenviar.
    watchLink: z
      .url({
        protocol: /^https$/,
        error: "El link de dónde ver tiene que ser una URL https válida",
      })
      .nullable()
      .optional(),
    // Idioma original (ISO 639-1, 2 o 3 letras en minúscula, ej.: "en"), países de origen en español y
    // cadenas (series). Opcionales en el alta manual; el import de TMDB los completa.
    originalLanguage: z
      .string({ error: "El idioma original tiene que ser texto" })
      .trim()
      .regex(/^[a-z]{2,3}$/, 'El idioma original tiene que ser un código ISO, ej.: "en"')
      .optional(),
    originCountries: z
      .array(z.string().trim().min(1).max(100), {
        error: "Los países de origen tienen que ser una lista de textos",
      })
      .max(20, "Se admiten hasta 20 países de origen")
      .optional(),
    networks: z
      .array(z.string().trim().min(1).max(100), {
        error: "Las cadenas tienen que ser una lista de textos",
      })
      .max(20, "Se admiten hasta 20 cadenas")
      .optional(),
    source: z
      .enum(TITLE_SOURCES, { error: 'El origen tiene que ser "tmdb" o "manual"' })
      .optional(),
    featured: z.boolean({ error: "Destacado tiene que ser true o false" }).optional(),
  },
  { error: unknownFieldError },
);

// POST y PUT: el título completo. Las temporadas son solo de series.
export const createTitleSchema = titleFields.refine(
  (title) => title.type === "series" || !title.seasons?.length,
  { error: "Las temporadas son solo para series", path: ["seasons"] },
);

// PATCH: cualquier subconjunto (ej.: { featured: true } para destacar). Que las temporadas sean de una serie
// se revisa en el controller, porque el tipo puede no venir en el body.
export const updateTitleSchema = titleFields
  .partial()
  .refine((obj) => Object.keys(obj).length > 0, { error: "Hay que mandar al menos un campo" });

// "true" / "false" de la query string a boolean. Lo reusan los filtros de calificaciones.
export const booleanParam = (label: string) =>
  z
    .enum(["true", "false"], { error: `${label} tiene que ser true o false` })
    .transform((value) => value === "true")
    .optional();

// "accion,comedia": uno o varios géneros separados por coma. Alcanza con que el título tenga uno (OR).
const genreList = z
  .string({
    error:
      "genre tiene que ser texto; para varios géneros, separalos con coma (ej.: accion,comedia)",
  })
  .transform((value) => [...new Set(value.split(",").map((genre) => genre.trim()))])
  .pipe(
    z.array(
      z.enum(TITLE_GENRES, {
        error: (issue) =>
          `El género "${String(issue.input)}" no está en la lista: ${TITLE_GENRES.join(", ")}`,
      }),
    ),
  );

const yearParam = (name: string) =>
  z.coerce
    .number({ error: `${name} tiene que ser un año (ej.: 1999)` })
    .int(`${name} tiene que ser un año entero (ej.: 1999)`)
    .min(YEAR_MIN, `${name} no puede ser anterior a ${YEAR_MIN}`)
    .max(YEAR_MAX, `${name} no puede ser posterior a ${YEAR_MAX}`)
    .optional();

// GET /api/titulos: todo llega como string, así que se coerciona. z.object (no strict): un parámetro
// desconocido se ignora (200 sin filtrar), igual que en películas.
export const listTitlesQuerySchema = z
  .object({
    page: z.coerce
      .number({ error: "page tiene que ser un número" })
      .int("page tiene que ser entero")
      .min(1, "page empieza en 1")
      .default(1),
    limit: z.coerce
      .number({ error: "limit tiene que ser un número" })
      .int("limit tiene que ser entero")
      .min(1, "limit mínimo: 1")
      .max(TITLES_LIMIT_MAX, `limit máximo: ${TITLES_LIMIT_MAX}`)
      .default(TITLES_LIMIT_DEFAULT),
    search: z.string().trim().min(1).max(100).optional(),
    type: z.enum(TITLE_TYPES, { error: 'type tiene que ser "movie" o "series"' }).optional(),
    genre: genreList.optional(),
    yearFrom: yearParam("yearFrom"),
    yearTo: yearParam("yearTo"),
    // Nombre exacto de una plataforma de GET /api/titulos/filtros (ej.: Netflix). Una que no existe da 200 sin resultados.
    provider: z.string().trim().min(1, "provider no puede estar vacío").max(100).optional(),
    featured: booleanParam("featured"),
    // Sin default acá: el service decide (activas para todos; el admin puede pedir inactivas o todas).
    // Un valor fuera de la lista da 400 para cualquier rol.
    estado: z
      .enum(TITLE_STATUSES, { error: 'estado tiene que ser "activas", "inactivas" o "todas"' })
      .optional(),
    // Dos formas de ordenar, sin default en el schema (el service pone "popular" si no viene ninguna):
    // `sort` (Descubrir) o el par viejo `sortBy` + `sortOrder` (catálogo, panel y búsqueda). No se mezclan.
    sort: z
      .enum(TITLE_SORTS, { error: `sort tiene que ser uno de: ${TITLE_SORTS.join(", ")}` })
      .optional(),
    sortBy: z
      .enum(TITLE_SORT_FIELDS, {
        error: `sortBy tiene que ser uno de: ${TITLE_SORT_FIELDS.join(", ")}`,
      })
      .optional(),
    sortOrder: z
      .enum(["asc", "desc"], { error: 'sortOrder tiene que ser "asc" o "desc"' })
      .optional(),
  })
  .refine(
    (query) =>
      query.yearFrom === undefined || query.yearTo === undefined || query.yearFrom <= query.yearTo,
    {
      error: "yearFrom no puede ser mayor que yearTo",
      path: ["yearFrom"],
    },
  )
  .refine(
    (query) =>
      query.sort === undefined || (query.sortBy === undefined && query.sortOrder === undefined),
    {
      error: "Usá sort o el par sortBy + sortOrder, no los dos",
      path: ["sort"],
    },
  )
  .refine((query) => query.sortOrder === undefined || query.sortBy !== undefined, {
    error: "sortOrder va junto con sortBy",
    path: ["sortOrder"],
  });

// DELETE /api/titulos/:id?permanente=true → baja física; sin el parámetro (o con false) → baja lógica.
// Misma query que películas.
export const deleteTitleQuerySchema = z.object({
  permanente: booleanParam("permanente"),
});

export type CreateTitleInput = z.infer<typeof createTitleSchema>;
export type UpdateTitleInput = z.infer<typeof updateTitleSchema>;
export type ListTitlesInput = z.infer<typeof listTitlesQuerySchema>;
export type DeleteTitleQuery = z.infer<typeof deleteTitleQuerySchema>;
