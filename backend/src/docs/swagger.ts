// Especificación Swagger 2.0 de la API de CineBox (F6, DF18: la consigna pide Swagger 2.0, no OpenAPI 3).
// Se sirve en /api/docs (interfaz) y /api/docs/swagger.json (el JSON). Cubre todos los endpoints propios y los de
// Better Auth que usa la app. Body y query params salen de los schemas de Zod (zod-to-swagger.ts); las respuestas,
// de definitions.ts. Cada respuesta de error trae su ejemplo con el mensaje REAL que devuelve ese código.
// Sin "host" ni "schemes": Swagger UI usa el mismo origen desde el que se abrió la página, así anda igual en local
// (localhost:5173 por el proxy de Vite, o localhost:3000) y en Render, sin variables de entorno.
import { definitions, ref } from "./definitions.js";
import { SwaggerSchema, zodToQueryParams, zodToSwagger } from "./zod-to-swagger.js";
import {
  createTitleSchema,
  deleteTitleQuerySchema,
  listTitlesQuerySchema,
  updateTitleSchema,
} from "../schemas/title.schema.js";
import { importTmdbSchema, searchTmdbQuerySchema } from "../schemas/tmdb.schema.js";
import {
  createRatingSchema,
  deleteRatingQuerySchema,
  listRatingsQuerySchema,
  myRatingsQuerySchema,
  summaryQuerySchema,
  updateRatingSchema,
  upsertRatingSchema,
} from "../schemas/rating.schema.js";
import {
  addItemSchema,
  createListSchema,
  deleteListQuerySchema,
  listListsQuerySchema,
  myListsQuerySchema,
  reorderItemsSchema,
  updateListSchema,
} from "../schemas/list.schema.js";
import { setPasswordSchema } from "../schemas/profile.schema.js";
import { chatSchema } from "../schemas/agent.schema.js";
import {
  homeSectionQuerySchema,
  releasesQuerySchema,
  tmdbTrendingQuerySchema,
} from "../schemas/home.schema.js";
import { SWIPE_EXCLUDE_MAX, swipeQuerySchema } from "../schemas/swipe.schema.js";
import { quizQuerySchema } from "../schemas/quiz.schema.js";
import {
  communityCriticsQuerySchema,
  communityListsQuerySchema,
  communityReviewsQuerySchema,
} from "../schemas/community.schema.js";

// ---- Piezas reutilizables ----

type Auth = "none" | "optional" | "required";

interface Operation {
  tag: string;
  summary: string;
  description?: string;
  auth?: Auth;
  parameters?: SwaggerSchema[];
  responses: Record<string, SwaggerSchema>;
  deprecated?: boolean;
  // Solo si no es JSON (ej.: la subida de la foto, multipart/form-data).
  consumes?: string[];
}

const AUTH_NOTE: Record<Auth, string> = {
  none: "",
  optional: "**Sesión opcional:** si hay, se lee (ej.: el admin ve más).",
  required: "**Requiere sesión** (cookie de Better Auth): sin ella, 401.",
};

function op({
  tag,
  summary,
  description,
  auth = "none",
  parameters = [],
  responses,
  deprecated,
  consumes,
}: Operation): SwaggerSchema {
  return {
    tags: [tag],
    summary,
    ...(consumes ? { consumes } : {}),
    description: [AUTH_NOTE[auth], description].filter(Boolean).join("\n\n"),
    parameters,
    responses,
    // [] = pública; [cookie, {}] = la cookie es opcional.
    security:
      auth === "required"
        ? [{ cookieAuth: [] }]
        : auth === "optional"
          ? [{ cookieAuth: [] }, {}]
          : [],
    ...(deprecated ? { deprecated: true } : {}),
  };
}

const pathParam = (
  name: string,
  description: string,
  extra: SwaggerSchema = {},
): SwaggerSchema => ({
  name,
  in: "path",
  required: true,
  type: "string",
  description,
  ...extra,
});
const idParam = (what: string) => pathParam("id", `Id de ${what} (24 caracteres hexadecimales)`);

const body = (schema: SwaggerSchema, description?: string): SwaggerSchema => ({
  name: "body",
  in: "body",
  required: true,
  schema,
  ...(description ? { description } : {}),
});

// El body de ejemplo que Swagger UI precarga en "Try it out". Los ids son placeholders: se reemplazan por uno real.
const withExample = (schema: SwaggerSchema, example: SwaggerSchema): SwaggerSchema => ({
  ...schema,
  example,
});

const page = (item: string): SwaggerSchema => ({
  type: "object",
  properties: { data: { type: "array", items: ref(item) }, meta: ref("PaginationMeta") },
});

const ok = (description: string, schema?: SwaggerSchema): SwaggerSchema => ({
  description,
  ...(schema ? { schema } : {}),
});

// ---- Errores de nuestra API: { success: false, error: { message, details? } } ----

const VALIDATION = "Los datos enviados no son válidos";

// Descripción y mensaje por defecto de cada código. El 404 depende del recurso (errorsFor).
const ERROR_DEFAULTS: Record<number, [string, string]> = {
  400: ["Datos inválidos (Zod: `details` con los errores por campo)", VALIDATION],
  401: ["Sin sesión", "Sesión requerida"],
  403: ["Sin permisos para esta acción (rol)", "No tenés permisos para realizar esta acción"],
  404: ["No existe, o quien pide no lo puede ver", "No encontrado"],
  409: ["El estado del recurso no permite la acción", "Conflicto"],
  429: [
    "Demasiados pedidos (header `Retry-After`)",
    "Mandaste demasiados mensajes. Esperá 30 segundos y probá de nuevo.",
  ],
  502: [
    "El servicio externo falló o tardó demasiado",
    "El servicio del asistente no está disponible. Probá de nuevo en un rato.",
  ],
  503: [
    "R2 no está configurado (faltan sus variables de entorno)",
    "La subida de imágenes no está disponible en este momento",
  ],
};

const errorExample = (message: string): SwaggerSchema => ({
  "application/json": {
    success: false,
    error:
      message === VALIDATION
        ? { message, details: { campo: ["Mensaje del error de ese campo"] } }
        : { message },
  },
});

// Un código (descripción y mensaje por defecto), [código, descripción] o [código, descripción, mensaje del ejemplo].
type ErrorSpec = number | [number, string] | [number, string, string];

// errorsFor("Lista no encontrada")(400, 401, [403, "…", "mensaje"], 404)
const errorsFor =
  (notFoundMessage: string) =>
  (...specs: ErrorSpec[]): Record<string, SwaggerSchema> =>
    Object.fromEntries(
      specs.map((spec) => {
        const [status, description, message] = typeof spec === "number" ? [spec] : spec;
        const [defaultDescription, defaultMessage] = ERROR_DEFAULTS[status];
        const exampleMessage = message ?? (status === 404 ? notFoundMessage : defaultMessage);
        return [
          String(status),
          {
            description: description ?? defaultDescription,
            schema: ref("Error"),
            examples: errorExample(exampleMessage),
          },
        ];
      }),
    );

const titleErrors = errorsFor("Título no encontrado");
const ratingErrors = errorsFor("Calificación no encontrada");
const listErrors = errorsFor("Lista no encontrada");
const sessionErrors = errorsFor("Sesión no encontrada");
const otherErrors = errorsFor("No encontrado");
const communityErrors = errorsFor("Usuario no encontrado");

const BAD_ID: ErrorSpec = [400, "Id mal formado", "El id no es válido"];

const permanenteParam = (schema: Parameters<typeof zodToQueryParams>[0]) =>
  zodToQueryParams(schema, {
    permanente: "true = baja física (definitiva); sin el parámetro o false = baja lógica",
  });

const ESTADO_HELP =
  'Solo admin y superadmin: "activas" (por defecto), "inactivas" o "todas". Con otro rol se ignora.';

// Póster y backdrop de los títulos cargados a mano (F7, DF39): las dos imágenes son iguales salvo el tamaño.
const TMDB_CONFLICT =
  'El título viene de TMDB (`source: "tmdb"`): su imagen la maneja TMDB y no se puede cambiar';

function titleImagePaths(
  kind: "poster" | "backdrop",
  label: string,
  size: string,
): Record<string, SwaggerSchema> {
  const field = kind === "poster" ? "posterUrl" : "backdropUrl";
  return {
    [`/api/titulos/{id}/${kind}`]: {
      put: op({
        tag: "Títulos",
        summary: `Subir o cambiar el ${label} de un título cargado a mano`,
        description:
          `F7, DF39. Solo admin y superadmin. \`multipart/form-data\` con la imagen en el campo \`imagen\`: JPG, PNG o WEBP (se verifica por el contenido, no solo por la extensión), de hasta 5 MB. ` +
          `El server la recorta (\`cover\`, sin deformar) a ${size} y la guarda como WEBP en Cloudflare R2 con la clave \`titulos/<id>/${kind}-<timestamp>.webp\`; ` +
          `en la base se guarda **solo la URL pública** (\`${field}\`). Si la imagen anterior era nuestra se borra de R2; una URL de otro sitio no se toca. ` +
          "Un título de TMDB no se puede modificar: 409.",
        auth: "required",
        consumes: ["multipart/form-data"],
        parameters: [
          idParam("el título"),
          {
            name: "imagen",
            in: "formData",
            type: "file",
            required: true,
            description: "La imagen (JPG, PNG o WEBP, máx. 5 MB)",
          },
        ],
        responses: {
          200: ok(`Título actualizado, con la URL nueva en \`${field}\``, ref("Title")),
          ...titleErrors(
            [
              400,
              "Id mal formado, falta el archivo, pesa más de 5 MB, no es JPG / PNG / WEBP o está dañado",
              "La imagen no puede pesar más de 5 MB",
            ],
            401,
            [403, "Rol `user`"],
            404,
            [
              409,
              TMDB_CONFLICT,
              "Este título fue importado: su póster y su backdrop se actualizan solos y no se pueden cambiar",
            ],
            503,
          ),
        },
      }),
      delete: op({
        tag: "Títulos",
        summary: `Quitar el ${label} de un título cargado a mano`,
        description:
          `Solo admin y superadmin. Deja \`${field}\` sin valor (el front vuelve al placeholder). Si la imagen era nuestra se borra de R2; una URL de otro sitio solo se desvincula. ` +
          "Sin imagen, 204 igual. Un título de TMDB no se puede modificar: 409.",
        auth: "required",
        parameters: [idParam("el título")],
        responses: {
          204: ok(`${label[0].toUpperCase()}${label.slice(1)} quitado`),
          ...titleErrors(BAD_ID, 401, [403, "Rol `user`"], 404, [
            409,
            TMDB_CONFLICT,
            "Este título fue importado: su póster y su backdrop se actualizan solos y no se pueden cambiar",
          ]),
        },
      }),
    },
  };
}

// ---- Títulos ----
const titlesPaths = {
  "/api/titulos": {
    get: op({
      tag: "Títulos",
      summary: "Catálogo paginado de películas y series",
      description:
        "Solo títulos activos, salvo que un admin pida `estado`. Es el listado del catálogo y de **Descubrir** (F10, DF56): todos los filtros son opcionales y se combinan (Y entre filtros). " +
        "**Orden:** `sort` = `popular` (por defecto), `puntaje`, `recientes` (estreno más nuevo primero, **solo lo ya estrenado**: hasta el fin del día de hoy en Argentina; los que no tienen fecha tampoco entran, y `total` cuenta solo esos) o `titulo` (A-Z). Los demás órdenes no filtran por fecha. El par viejo `sortBy` + `sortOrder` (catálogo, panel y búsqueda) sigue andando, pero no se puede mezclar con `sort` (400). " +
        "Los que no tienen el dato del orden (ej.: sin puntaje) quedan al final y el desempate es siempre por `_id`: las páginas no repiten títulos. " +
        "**Paginado:** `page` desde 1 y `limit` de 1 a 60 (24 por defecto); `meta` trae `total` y `totalPages`, y una página más allá de la última da `data` vacío. " +
        "Las opciones para armar los filtros salen de `GET /api/titulos/filtros`.",
      auth: "optional",
      parameters: zodToQueryParams(listTitlesQuerySchema, {
        page: "Página, desde 1. Ej.: `1`",
        limit: "Resultados por página, de 1 a 60 (por defecto 24). Ej.: `24`",
        search:
          "Busca en el título, en el título original y en los títulos alternativos, sin distinguir mayúsculas ni tildes (DF61, DF68). Ej.: `padrino`, `prisoners`, `seven` o `nino`",
        type: "Solo películas (`movie`) o solo series (`series`)",
        genre:
          "Uno o varios géneros separados por coma; alcanza con que el título tenga uno. Ej.: `accion,comedia`",
        yearFrom: "Año de estreno mínimo (incluido). Ej.: `2000`",
        yearTo: "Año de estreno máximo (incluido). Ej.: `2020`",
        provider:
          "Plataforma en Argentina, con el nombre exacto de `GET /api/titulos/filtros`. Ej.: `Netflix`. Una que no existe da `data` vacío",
        featured: "true = solo destacados",
        estado: ESTADO_HELP,
        sort: "Orden de Descubrir: `popular` (por defecto si no se manda ningún orden), `puntaje`, `recientes` (más nuevos primero y sin estrenos futuros: hasta hoy, hora de Argentina) o `titulo`. Ej.: `recientes`",
        sortBy:
          "Orden viejo (catálogo, panel y búsqueda): campo por el que ordenar. No se combina con `sort`",
        sortOrder: "Sentido del orden viejo (`desc` por defecto). Solo junto con `sortBy`",
      }),
      responses: { 200: ok("Página de títulos", page("Title")), ...titleErrors(400) },
    }),
    post: op({
      tag: "Títulos",
      summary: "Crear un título (alta manual)",
      description:
        "Solo admin y superadmin. `createdBy` = el admin. Un campo de más (ej.: `active`) da 400.",
      auth: "required",
      parameters: [body(zodToSwagger(createTitleSchema))],
      responses: {
        201: ok("Título creado", ref("Title")),
        ...titleErrors(
          [
            400,
            'Zod, o ya hay un título con ese tipo y tmdbId ("Ya existe un título con ese id externo")',
          ],
          401,
          [403, "Rol `user`"],
        ),
      },
    }),
  },
  "/api/titulos/filtros": {
    get: op({
      tag: "Títulos",
      summary: "Opciones para los filtros de Descubrir",
      description:
        "F10, DF56. Lo que hay para elegir **hoy** en el catálogo (solo títulos activos): los géneros de películas y de series con su cantidad, el rango de años de estreno y las plataformas con suscripción en Argentina. " +
        "Los valores se usan tal cual en `genre`, `yearFrom`, `yearTo` y `provider` de `GET /api/titulos`. Sin parámetros.",
      auth: "none",
      responses: {
        200: {
          ...ok("Opciones de filtro", ref("TitleFilterOptions")),
          examples: {
            "application/json": {
              genres: {
                movie: [
                  { genre: "accion", count: 38 },
                  { genre: "comedia", count: 21 },
                ],
                series: [
                  { genre: "drama", count: 53 },
                  { genre: "fantasia", count: 21 },
                ],
              },
              years: { min: 1964, max: 2026 },
              providers: [
                {
                  provider: "Netflix",
                  logoUrl: "https://image.tmdb.org/t/p/w92/rK1KljqmbvO9HQa1PBFLILWah72.png",
                  count: 31,
                },
                { provider: "HBO Max", logoUrl: null, count: 31 },
              ],
            },
          },
        },
      },
    }),
  },
  "/api/titulos/tmdb/{type}/{tmdbId}": {
    get: op({
      tag: "Títulos",
      summary: "Título por id de TMDB (lo trae y lo guarda si no está)",
      description:
        "Pública: guardarlo en caché es una operación del sistema (DF14). No reactiva uno dado de baja.",
      auth: "optional",
      parameters: [
        pathParam("type", "Tipo", { enum: ["movie", "series"] }),
        pathParam("tmdbId", "Id de TMDB", { type: "integer", minimum: 1 }),
      ],
      responses: {
        200: ok("Ya estaba en el catálogo", ref("Title")),
        201: ok("Se trajo de TMDB y se guardó ahora", ref("Title")),
        ...titleErrors(
          [400, "`type` distinto de movie/series o `tmdbId` no entero positivo"],
          [
            404,
            'No existe en TMDB; o está dado de baja y quien pide no es admin ("Título no encontrado")',
            "Ese título no existe en el catálogo externo",
          ],
        ),
      },
    }),
  },
  "/api/titulos/{id}": {
    get: op({
      tag: "Títulos",
      summary: "Detalle de un título",
      description:
        'DF74, "Dónde ver en Argentina": `watchLink` es la página de TMDB para Argentina (`.../watch?locale=AR`), desde donde cada plataforma lleva directo al título (TMDB no da links directos por plataforma: los datos son de JustWatch, ya atribuidos en el footer). Cada plataforma de `providersAR` trae además `homepage`, la home de la plataforma (o `null` si no está en la tabla `lib/streaming-platforms`): es el respaldo cuando no hay `watchLink`. Los dos se completan con `npm run resync:tmdb`.',
      auth: "optional",
      parameters: [idParam("el título")],
      responses: {
        200: ok("Título", ref("Title")),
        ...titleErrors(BAD_ID, [404, "No existe o está inactivo (salvo para admin)"]),
      },
    }),
    put: op({
      tag: "Títulos",
      summary: "Reemplazar un título (objeto completo)",
      description:
        "Solo admin y superadmin. Lo opcional que no venga vuelve a su valor por defecto.",
      auth: "required",
      parameters: [idParam("el título"), body(zodToSwagger(createTitleSchema))],
      responses: {
        200: ok("Título reemplazado", ref("Title")),
        ...titleErrors(400, 401, [403, "Rol `user`"], 404),
      },
    }),
    patch: op({
      tag: "Títulos",
      summary: "Editar parte de un título",
      description: 'Solo admin y superadmin. Ej.: `{ "featured": true }` lo destaca.',
      auth: "required",
      parameters: [
        idParam("el título"),
        body(zodToSwagger(updateTitleSchema), "Al menos un campo"),
      ],
      responses: {
        200: ok("Título actualizado", ref("Title")),
        ...titleErrors(400, 401, [403, "Rol `user`"], 404),
      },
    }),
    delete: op({
      tag: "Títulos",
      summary: "Dar de baja un título (lógica o física)",
      description:
        "Solo admin y superadmin. Sin `permanente`: baja lógica (200, idempotente; no toca las imágenes). Con `permanente=true`: baja física (204), que además borra de R2 las imágenes del título (DF39; si R2 falla se loguea y se sigue).",
      auth: "required",
      parameters: [idParam("el título"), ...permanenteParam(deleteTitleQuerySchema)],
      responses: {
        200: ok("Baja lógica: el título con active=false", ref("Title")),
        204: ok("Baja física: eliminado, sin body"),
        ...titleErrors(
          [400, "Id mal formado, o `permanente` distinto de true/false"],
          401,
          [403, "Rol `user`"],
          404,
        ),
      },
    }),
  },
  "/api/titulos/{id}/restaurar": {
    patch: op({
      tag: "Títulos",
      summary: "Restaurar un título dado de baja",
      description: "Solo admin y superadmin. Idempotente.",
      auth: "required",
      parameters: [idParam("el título")],
      responses: {
        200: ok("Título activo", ref("Title")),
        ...titleErrors(BAD_ID, 401, [403, "Rol `user`"], 404),
      },
    }),
  },
  ...titleImagePaths("poster", "póster", "500 × 750 px (2:3)"),
  ...titleImagePaths("backdrop", "backdrop", "1280 × 720 px (16:9)"),
};

// ---- TMDB ----
const tmdbPaths = {
  "/api/tmdb/buscar": {
    get: op({
      tag: "TMDB",
      summary: "Buscar en TMDB",
      description:
        "`type=all` usa /search/multi y descarta personas. `meta` es la de TMDB (20 por página).",
      parameters: zodToQueryParams(searchTmdbQuerySchema, { q: "Texto a buscar" }),
      responses: {
        200: ok("Resultados", page("TmdbSearchResult")),
        ...otherErrors([400, "Sin `q` o query inválida"]),
      },
    }),
  },
  "/api/tmdb/importar": {
    post: op({
      tag: "TMDB",
      summary: "Importar los títulos más populares de TMDB",
      description: "Solo admin y superadmin. Entre 0 y 200 por tipo, al menos uno mayor que 0.",
      auth: "required",
      parameters: [body(zodToSwagger(importTmdbSchema))],
      responses: {
        200: ok("Resumen del import", ref("ImportSummary")),
        ...otherErrors(400, 401, [403, "Rol `user`"]),
      },
    }),
  },
};

// ---- Calificaciones ----
const RATING_OF_OTHER = "No tenés permisos para modificar una calificación de otro usuario";
const BAD_TITLE_ID: ErrorSpec = [
  400,
  "Id del título mal formado, o temporada inválida (en una película o inexistente)",
  "El id del título no es válido",
];
const ratingsPaths = {
  "/api/calificaciones": {
    get: op({
      tag: "Calificaciones",
      summary: "Reseñas públicas paginadas",
      description:
        "Solo las que tienen reseña, activas y de títulos activos, de la más reciente a la más vieja.",
      auth: "optional",
      parameters: zodToQueryParams(listRatingsQuerySchema, {
        userId: "Solo las de ese usuario",
        season: "Solo las de esa temporada",
        estado: ESTADO_HELP,
      }),
      responses: { 200: ok("Página de reseñas", page("Rating")), ...ratingErrors(400) },
    }),
    post: op({
      tag: "Calificaciones",
      summary: "Crear mi calificación de un título",
      description:
        "DF59. Cualquier rol, siempre **a nombre de quien pide**: el `userId` sale de la sesión y no se puede mandar (campo no permitido → 400). El admin califica con su propio usuario (contenido editorial de CineBox). " +
        "`titleId` obligatorio; `season` null u omitido = el título completo, un número = esa temporada (solo series). Además hace falta al menos un dato: `score` (0,5 a 5 en pasos de 0,5), `watched`, `liked`, `watchlist`, `review`, `hasSpoilers` o `watchedAt`. " +
        "Si ya existe la calificación de ese título y temporada, **409** (no la pisa): para cambiarla, `PUT /api/calificaciones/titulo/{titleId}` o `PATCH /api/calificaciones/{id}`.",
      auth: "required",
      parameters: [
        body(
          withExample(zodToSwagger(createRatingSchema), {
            titleId: "ID_DE_UN_TITULO",
            season: null,
            score: 4.5,
            review: "Muy buena: el final no me lo esperaba.",
            watched: true,
            liked: true,
            watchlist: false,
            hasSpoilers: false,
          }),
          "Reemplazá ID_DE_UN_TITULO por el `_id` de un título (se obtiene con `GET /api/titulos`)",
        ),
      ],
      responses: {
        201: ok("Creada", ref("Rating")),
        ...ratingErrors(
          [
            400,
            "Zod (titleId inválido, puntaje fuera de rango, campo no permitido, ningún dato) o temporada inválida (en una película o inexistente)",
          ],
          401,
          [404, "Título inexistente o dado de baja", "Título no encontrado"],
          [
            409,
            "Ya tenés una calificación de ese título y temporada",
            "Ya tenés una calificación de este título (id 665f1c2ab1d4e8a9f0c12345). Para cambiarla usá PUT /api/calificaciones/titulo/:titleId o PATCH /api/calificaciones/:id",
          ],
        ),
      },
    }),
  },
  "/api/calificaciones/mias": {
    get: op({
      tag: "Calificaciones",
      summary: "Mis calificaciones",
      description:
        "Todas las propias (también las ocultas por moderación), de títulos activos. " +
        "`type` (`movie` o `series`) filtra por el tipo del título: es el filtro del perfil (F7, DF41).",
      auth: "required",
      parameters: zodToQueryParams(myRatingsQuerySchema),
      responses: { 200: ok("Página de calificaciones", page("Rating")), ...ratingErrors(400, 401) },
    }),
  },
  "/api/calificaciones/titulo/{titleId}/resumen": {
    get: op({
      tag: "Calificaciones",
      summary: "Resumen de la comunidad de un título",
      description: "Promedio, cantidades y distribución. Con sesión suma `mia`.",
      auth: "optional",
      parameters: [
        pathParam("titleId", "Id del título"),
        ...zodToQueryParams(summaryQuerySchema, { season: "Temporada (solo series)" }),
      ],
      responses: {
        200: ok("Resumen", ref("RatingSummary")),
        ...ratingErrors(BAD_TITLE_ID, [
          404,
          "Título inexistente o dado de baja",
          "Título no encontrado",
        ]),
      },
    }),
  },
  "/api/calificaciones/titulo/{titleId}": {
    put: op({
      tag: "Calificaciones",
      summary: "Crear o actualizar mi calificación de un título (upsert)",
      description:
        "Una por usuario, título y temporada (`season` null = el título completo). `score` va de 0,5 a 5 en pasos de 0,5; `watchedAt` no puede ser futura. " +
        '**Modo deslizar:** Me gusta = `{"season": null, "liked": true}`; Ya la vi = `{"season": null, "watched": true}` (puede sumar `score`); Quiero verla = `{"season": null, "watchlist": true}`.',
      auth: "required",
      parameters: [
        pathParam("titleId", "Id del título"),
        body(zodToSwagger(upsertRatingSchema), "Al menos un dato además de season"),
      ],
      responses: {
        200: ok("Actualizada", ref("Rating")),
        201: ok("Creada", ref("Rating")),
        ...ratingErrors([400, "Zod, id del título mal formado o temporada inválida"], 401, [
          404,
          "Título inexistente o dado de baja",
          "Título no encontrado",
        ]),
      },
    }),
  },
  "/api/calificaciones/{id}": {
    get: op({
      tag: "Calificaciones",
      summary: "Una calificación",
      auth: "optional",
      parameters: [idParam("la calificación")],
      responses: {
        200: ok("Calificación", ref("Rating")),
        ...ratingErrors(BAD_ID, [
          404,
          "No existe, o está oculta / su título dado de baja (salvo dueño o admin)",
        ]),
      },
    }),
    patch: op({
      tag: "Calificaciones",
      summary: "Editar una calificación",
      description:
        "La propia, cualquier rol. Una ajena, solo admin y superadmin (DF59). Cualquier subconjunto de campos, con al menos uno. " +
        "**Cambiar de título o temporada (DF61):** `titleId` mueve la calificación a otro título y `season` a otra temporada (`null` = el título completo). " +
        "Si cambia el título y no mandás `season`, pasa al título completo. El destino tiene que ser un título activo (**404** si no existe o está dado de baja), " +
        "la temporada tiene que ser de una serie y existir (**400**) y el dueño no puede tener ya otra calificación de ese título y temporada (**409**). " +
        "Si no mandás `titleId` ni `season` (o mandás los mismos), no se valida nada de eso.",
      auth: "required",
      parameters: [
        idParam("la calificación"),
        body(
          withExample(zodToSwagger(updateRatingSchema), {
            titleId: "ID_DE_OTRO_TITULO",
            season: null,
            score: 4,
            review: "La puse en el título equivocado; esta es la que quería reseñar.",
            watched: true,
            liked: false,
            watchlist: false,
            hasSpoilers: false,
          }),
          "Reemplazá ID_DE_OTRO_TITULO por el `_id` de un título (se obtiene con `GET /api/titulos?search=`). Borrá `titleId` y `season` si solo editás los datos",
        ),
      ],
      responses: {
        200: ok("Actualizada (con el título nuevo si se movió)", ref("Rating")),
        ...ratingErrors(
          [
            400,
            "Zod (campo no permitido, titleId mal formado, puntaje fuera de rango, ningún campo) o temporada inválida (en una película o inexistente)",
          ],
          401,
          [403, "`user` sobre una ajena", RATING_OF_OTHER],
          [
            404,
            "La calificación no existe (o está oculta y no sos dueño ni admin), o el título de destino no existe o está dado de baja",
            "Título no encontrado",
          ],
          [
            409,
            "El dueño ya tiene otra calificación de ese título y temporada",
            "Ya tenés una calificación de ese título (id 665f1c2ab1d4e8a9f0c12345). Editá esa o eliminala antes de mover esta",
          ],
        ),
      },
    }),
    delete: op({
      tag: "Calificaciones",
      summary: "Borrar u ocultar una calificación",
      description:
        "Dueño: baja física (204). Admin sobre una ajena: baja lógica (200, moderación) o, con `permanente=true`, física (204).",
      auth: "required",
      parameters: [idParam("la calificación"), ...permanenteParam(deleteRatingQuerySchema)],
      responses: {
        200: ok("Oculta (baja lógica)", ref("Rating")),
        204: ok("Eliminada (baja física)"),
        ...ratingErrors(
          [400, "Id mal formado, o `permanente` distinto de true/false"],
          401,
          [403, "`user` sobre una ajena", RATING_OF_OTHER],
          404,
        ),
      },
    }),
  },
  "/api/calificaciones/{id}/restaurar": {
    patch: op({
      tag: "Calificaciones",
      summary: "Restaurar una calificación oculta",
      description: "Solo admin y superadmin. Idempotente.",
      auth: "required",
      parameters: [idParam("la calificación")],
      responses: {
        200: ok("Activa", ref("Rating")),
        ...ratingErrors(BAD_ID, 401, [403, "Rol `user`"], 404),
      },
    }),
  },
};

// ---- Listas ----
const LIST_OWNER_OR_ADMIN =
  "El dueño, o admin y superadmin sobre una lista PÚBLICA ajena (DF59). Un `user` sobre una ajena que ve: 403; si no la ve, 404. Una PRIVADA ajena no se toca ni siendo admin: 403 (DF35).";
const LIST_OF_OTHER = "No tenés permisos para modificar una lista de otro usuario";
const listsPaths = {
  "/api/listas": {
    get: op({
      tag: "Listas",
      summary: "Listas públicas paginadas",
      description:
        "Sin `estado`: solo públicas y activas, para cualquier rol (DF34). Un admin con `estado` ve también las privadas; las privadas ajenas llegan solo con `_id`, `name`, `owner`, `isPublic`, `itemsCount` y `active` (`PrivateListStub`, DF35).",
      auth: "optional",
      parameters: zodToQueryParams(listListsQuerySchema, {
        ownerId: "Solo las de ese usuario",
        search: "Busca en el nombre",
        estado: ESTADO_HELP,
      }),
      responses: {
        200: ok("Página de listas (`ListSummary` o `PrivateListStub`)", page("ListSummary")),
        ...listErrors(400),
      },
    }),
    post: op({
      tag: "Listas",
      summary: "Crear una lista",
      description:
        "Cualquier rol, siempre **a nombre de quien pide** (`ownerId` sale de la sesión): el admin crea listas con su usuario (contenido editorial de CineBox). `isPublic` por defecto true. `items` opcional, sin títulos repetidos.",
      auth: "required",
      parameters: [
        body(
          withExample(zodToSwagger(createListSchema), {
            name: "Para ver en familia",
            description: "Películas para un domingo de lluvia.",
            isPublic: true,
            items: [{ titleId: "ID_DE_UN_TITULO", note: "La de arranque" }],
          }),
          "Reemplazá ID_DE_UN_TITULO por el `_id` de un título, o borrá `items` para crear la lista vacía",
        ),
      ],
      responses: {
        201: ok("Lista creada", ref("ListDetail")),
        ...listErrors(400, 401, [
          404,
          "Algún título no existe o está dado de baja",
          "Título no encontrado: 665f1c2ab1d4e8a9f0c12345",
        ]),
      },
    }),
  },
  "/api/listas/mias": {
    get: op({
      tag: "Listas",
      summary: "Mis listas",
      description:
        "Públicas, privadas y ocultas. Con `contiene`, cada una dice si ya tiene ese título.",
      auth: "required",
      parameters: zodToQueryParams(myListsQuerySchema, { contiene: "Id de un título" }),
      responses: { 200: ok("Página de listas", page("ListSummary")), ...listErrors(400, 401) },
    }),
  },
  "/api/listas/{id}": {
    get: op({
      tag: "Listas",
      summary: "Detalle de una lista",
      description:
        "Una privada solo la ve su dueño (404 para cualquier otro, admin incluido, DF35).",
      auth: "optional",
      parameters: [idParam("la lista")],
      responses: {
        200: ok("Lista con sus títulos", ref("ListDetail")),
        ...listErrors(BAD_ID, [
          404,
          "No existe, es privada y no es tuya, u oculta (salvo dueño o admin)",
        ]),
      },
    }),
    patch: op({
      tag: "Listas",
      summary: "Editar nombre, descripción o visibilidad",
      description: `${LIST_OWNER_OR_ADMIN} No toca \`active\`: una oculta que pasa a privada sigue oculta.`,
      auth: "required",
      parameters: [idParam("la lista"), body(zodToSwagger(updateListSchema), "Al menos un campo")],
      responses: {
        200: ok("Lista actualizada", ref("ListDetail")),
        ...listErrors(
          400,
          401,
          [
            403,
            "`user` sobre una ajena que ve; admin o superadmin sobre una PRIVADA ajena",
            LIST_OF_OTHER,
          ],
          404,
        ),
      },
    }),
    delete: op({
      tag: "Listas",
      summary: "Borrar u ocultar una lista",
      description:
        "Dueño: baja física (204). Admin y superadmin sobre una PÚBLICA ajena: baja lógica (200) o, con `permanente=true`, física (204). Sobre una PRIVADA ajena, 403 (DF35).",
      auth: "required",
      parameters: [idParam("la lista"), ...permanenteParam(deleteListQuerySchema)],
      responses: {
        200: ok("Oculta (baja lógica)", ref("ListDetail")),
        204: ok("Eliminada (baja física)"),
        ...listErrors(
          [400, "Id mal formado, o `permanente` distinto de true/false"],
          401,
          [
            403,
            '`user` sobre una ajena que ve; admin o superadmin sobre una privada ajena ("Las listas privadas son de su dueño: no se pueden moderar")',
            "No tenés permisos para borrar una lista de otro usuario",
          ],
          404,
        ),
      },
    }),
  },
  "/api/listas/{id}/restaurar": {
    patch: op({
      tag: "Listas",
      summary: "Restaurar una lista oculta",
      description: "Solo admin y superadmin, sobre listas públicas (o propias). Idempotente.",
      auth: "required",
      parameters: [idParam("la lista")],
      responses: {
        200: ok("Lista activa", ref("ListDetail")),
        ...listErrors(
          BAD_ID,
          401,
          [
            403,
            'Rol `user`; o una privada ajena ("Las listas privadas son de su dueño: no se pueden moderar")',
          ],
          404,
        ),
      },
    }),
  },
  "/api/listas/{id}/items": {
    post: op({
      tag: "Listas",
      summary: "Agregar un título al final de la lista",
      description: LIST_OWNER_OR_ADMIN,
      auth: "required",
      parameters: [idParam("la lista"), body(zodToSwagger(addItemSchema))],
      responses: {
        201: ok("Lista con el título agregado", ref("ListDetail")),
        ...listErrors(
          [400, "Zod, lista llena o el título ya está", "El título ya está en la lista"],
          401,
          [
            403,
            "`user` sobre una ajena que ve; admin o superadmin sobre una PRIVADA ajena",
            LIST_OF_OTHER,
          ],
          [404, 'La lista, o el título ("Título no encontrado"), no existe'],
        ),
      },
    }),
  },
  "/api/listas/{id}/items/orden": {
    put: op({
      tag: "Listas",
      summary: "Reordenar los títulos",
      description: `${LIST_OWNER_OR_ADMIN} Hay que mandar exactamente los títulos visibles de la lista, en el orden nuevo.`,
      auth: "required",
      parameters: [idParam("la lista"), body(zodToSwagger(reorderItemsSchema))],
      responses: {
        200: ok("Lista reordenada", ref("ListDetail")),
        ...listErrors(
          400,
          401,
          [
            403,
            "`user` sobre una ajena que ve; admin o superadmin sobre una PRIVADA ajena",
            LIST_OF_OTHER,
          ],
          404,
        ),
      },
    }),
  },
  "/api/listas/{id}/items/{titleId}": {
    delete: op({
      tag: "Listas",
      summary: "Quitar un título de la lista",
      description: LIST_OWNER_OR_ADMIN,
      auth: "required",
      parameters: [idParam("la lista"), pathParam("titleId", "Id del título")],
      responses: {
        200: ok("Lista sin ese título", ref("ListDetail")),
        ...listErrors(
          BAD_ID,
          401,
          [
            403,
            "`user` sobre una ajena que ve; admin o superadmin sobre una PRIVADA ajena",
            LIST_OF_OTHER,
          ],
          [
            404,
            'La lista no existe ("Lista no encontrada") o el título no estaba',
            "El título no está en la lista",
          ],
        ),
      },
    }),
  },
};

// ---- Sesiones (propias y, para el admin, de otro usuario). Nunca devuelven tokens (DF37) ----
const CURRENT_SESSION: ErrorSpec = [
  400,
  "Es la sesión actual de quien pide",
  "Es tu sesión actual: para cerrarla usá Cerrar sesión",
];
const OTHER_USER_403: ErrorSpec = [
  403,
  'Rol `user` ("No tenés permisos para realizar esta acción"), o un admin sobre un admin o superadmin',
  "Un administrador solo puede gestionar usuarios con rol usuario",
];
const USER_NOT_FOUND: ErrorSpec = [404, "El usuario no existe", "Usuario no encontrado"];
const userIdParam = pathParam("userId", "Id del usuario (Better Auth)");
const sessionsList = (description: string) =>
  ok(description, {
    type: "object",
    properties: { data: { type: "array", items: ref("Session") } },
  });
const revokedCount = (description: string) =>
  ok(description, { type: "object", properties: { revoked: { type: "integer", example: 2 } } });
const ADMIN_SESSIONS_RULE =
  "Solo admin y superadmin. Un admin, solo sobre usuarios con rol `user` (o sobre sí mismo); el superadmin, sobre todos (DF17).";

const sessionsPaths = {
  "/api/sesiones": {
    get: op({
      tag: "Sesiones",
      summary: "Mis sesiones activas",
      description:
        "Cualquier rol. Solo las no vencidas, la actual primero (`current: true`). Sin tokens (DF37).",
      auth: "required",
      responses: { 200: sessionsList("Sesiones"), ...sessionErrors(401) },
    }),
  },
  "/api/sesiones/otras": {
    delete: op({
      tag: "Sesiones",
      summary: "Cerrar todas mis sesiones menos la actual",
      auth: "required",
      responses: { 200: revokedCount("Cuántas se cerraron"), ...sessionErrors(401) },
    }),
  },
  "/api/sesiones/{id}": {
    delete: op({
      tag: "Sesiones",
      summary: "Cerrar una de mis sesiones",
      description:
        'La actual no se cierra acá: para eso está "Cerrar sesión" (POST /api/auth/sign-out).',
      auth: "required",
      parameters: [pathParam("id", "Id de la sesión (el de GET /api/sesiones)")],
      responses: {
        204: ok("Sesión cerrada"),
        ...sessionErrors(CURRENT_SESSION, 401, [404, "No existe, venció o no es tuya"]),
      },
    }),
  },
  "/api/sesiones/usuario/{userId}": {
    get: op({
      tag: "Sesiones",
      summary: "Sesiones activas de un usuario (admin)",
      description: `${ADMIN_SESSIONS_RULE} Mismo formato que /api/sesiones, sin tokens.`,
      auth: "required",
      parameters: [userIdParam],
      responses: {
        200: sessionsList("Sesiones del usuario"),
        ...sessionErrors(401, OTHER_USER_403, USER_NOT_FOUND),
      },
    }),
    delete: op({
      tag: "Sesiones",
      summary: "Cerrar todas las sesiones de un usuario (admin)",
      description: `${ADMIN_SESSIONS_RULE} Si es uno mismo, todas menos la actual.`,
      auth: "required",
      parameters: [userIdParam],
      responses: {
        200: revokedCount("Cuántas se cerraron"),
        ...sessionErrors(401, OTHER_USER_403, USER_NOT_FOUND),
      },
    }),
  },
  "/api/sesiones/usuario/{userId}/{sessionId}": {
    delete: op({
      tag: "Sesiones",
      summary: "Cerrar una sesión de un usuario (admin)",
      description: ADMIN_SESSIONS_RULE,
      auth: "required",
      parameters: [
        userIdParam,
        pathParam("sessionId", "Id de la sesión (el de GET /api/sesiones/usuario/{userId})"),
      ],
      responses: {
        204: ok("Sesión cerrada"),
        ...sessionErrors(CURRENT_SESSION, 401, OTHER_USER_403, [
          404,
          'El usuario no existe ("Usuario no encontrado"), o la sesión no existe, venció o no es de ese usuario',
        ]),
      },
    }),
  },
};

// ---- Asistente (F8, DF43) ----
const agentPaths = {
  "/api/agente/chat": {
    post: op({
      tag: "Agente",
      summary: "Conversar con el asistente",
      description:
        "F8, DF43. El modelo (Groq) responde usando **herramientas** de solo lectura sobre nuestra base: `buscar_titulos` (con edad máxima y palabra clave), `detalle_titulo`, `mis_calificaciones`, `mis_listas`, `recomendar` y `titulos_parecidos` (DF63: a partir de títulos que nombra el usuario, con los motivos de cada uno) (hasta 5 vueltas por pedido). " +
        "Las herramientas personales usan **siempre el usuario de la sesión**. " +
        "La conversación **no se guarda**: el front manda el historial (hasta 20 mensajes de 2000 caracteres; el último, del usuario) y el backend se queda con los últimos 6 (DF64). Las respuestas del asistente pueden traer `titleIds` (los ids de las tarjetas que mostró) para que no se repitan recomendaciones (DF68). Sin streaming. " +
        "Si Groq limita los tokens por minuto (429), espera el `retry-after` si es corto y reintenta una vez; si sigue limitando responde 503 con `Retry-After`. " +
        "Límite: **20 mensajes por minuto por usuario**.",
      auth: "required",
      parameters: [
        body({
          ...zodToSwagger(chatSchema),
          example: {
            messages: [
              {
                role: "user",
                content:
                  "Me gustaron Interestelar, El origen y Matrix: recomendame una película y explicame por qué",
              },
            ],
          },
        }),
      ],
      responses: {
        200: ok("Respuesta y tarjetas de los títulos nombrados", ref("AgentReply")),
        ...otherErrors(
          [400, "Zod (`details`), o la conversación es demasiado larga para el modelo"],
          401,
          429,
          [502, "Groq falló o tardó demasiado"],
          [
            503,
            "Falta `GROQ_API_KEY`, o Groq está limitando los pedidos (con `Retry-After`)",
            "Hay muchas consultas en este momento. Probá de nuevo en unos segundos.",
          ],
        ),
      },
    }),
  },
};

// ---- Inicio (F9, DF45 a DF47) ----
const cardExample = (extra: SwaggerSchema): SwaggerSchema => ({
  id: "665f1c2ab1d4e8a9f0c12345",
  title: "Resident Evil: Noche cero",
  year: 2026,
  type: "movie",
  genre: "terror",
  posterUrl: "https://image.tmdb.org/t/p/w500/ejemplo.jpg",
  backdropUrl: "https://image.tmdb.org/t/p/w1280/ejemplo.jpg",
  overview: "Un repartidor queda atrapado en la ciudad la noche en que empieza el brote…",
  tmdbRating: 7.5,
  ...extra,
});
const HOME_PARAMS = zodToQueryParams(homeSectionQuerySchema, {
  type: "Solo películas (movie) o solo series (series); sin el parámetro, las dos",
  limit: "Cuántos títulos traer (1 a 20)",
});
const homeExample = (extra: SwaggerSchema = {}): SwaggerSchema => ({
  "application/json": {
    data: [
      {
        _id: "665f1c2ab1d4e8a9f0c12345",
        type: "movie",
        title: "El Padrino",
        releaseDate: "1972-03-14T00:00:00.000Z",
        genres: ["drama", "crimen"],
        posterUrl: "https://image.tmdb.org/t/p/w500/ejemplo.jpg",
        backdropUrl: "https://image.tmdb.org/t/p/w1280/ejemplo.jpg",
        tmdbId: 238,
        tmdbRating: 8.7,
        popularity: 152.4,
        source: "tmdb",
        featured: false,
        active: true,
      },
    ],
    ...extra,
  },
});
const homeOk = (description: string, definition: string, extra?: SwaggerSchema): SwaggerSchema => ({
  ...ok(description, ref(definition)),
  examples: homeExample(extra),
});

const swipePaths = {
  "/api/deslizar": {
    get: op({
      tag: "Deslizar",
      summary: "Próximo lote de tarjetas del Modo deslizar",
      description:
        "F10, DF51, DF53 y DF70. **Personal y de todas las épocas:** con tu historial (lo que viste y cómo lo calificaste, tus reseñas, tus Me gusta, tu Quiero ver y tus listas) se puntúa lo que más se parece, y lo parecido a lo que calificaste con 2 o menos **resta**. Sin historial, o si no alcanza, salen los mejor puntuados de cualquier época (con póster y votos suficientes; `meta.personalized` lo dice). " +
        "Solo títulos **ya estrenados** (hasta hoy en Argentina) y con al menos 300 votos si el dato existe. " +
        "**Diversidad y azar:** como mucho ~30 % del lote de una misma década y, con `type=all`, ni todo películas ni todo series; el orden tiene azar, así que dos pedidos seguidos no dan el mismo lote. Ya no importa estrenos de TMDB. " +
        "No vuelven los títulos con alguna marca tuya (La vi, Me gusta, Para ver, puntaje o reseña) ni los que están en cualquiera de tus listas. " +
        "Pasar una tarjeta sin marcarla no guarda nada: para que no vuelva, mandá su id en `exclude`. No hay paginado: el siguiente pedido, con lo ya marcado y lo excluido, trae las que siguen. Cada marca se guarda con `PUT /api/calificaciones/titulo/{titleId}`.",
      auth: "required",
      parameters: zodToQueryParams(swipeQuerySchema, {
        type: "all (intercala), solo películas (movie) o solo series (series)",
        limit: "Cuántas tarjetas traer (1 a 20; por defecto 20)",
        exclude: `Ids de títulos que no tienen que venir, separados por coma (hasta ${SWIPE_EXCLUDE_MAX})`,
      }),
      responses: {
        200: {
          ...ok(
            "Tarjetas; `data` vacío si no queda ninguna fuera de lo marcado y lo excluido",
            ref("SwipeDeck"),
          ),
          examples: {
            "application/json": {
              data: [cardExample({})],
              meta: { rangeDays: null, personalized: true },
            },
          },
        },
        ...otherErrors(400, 401),
      },
    }),
  },
};

const quizPaths = {
  "/api/que-veo-hoy": {
    get: op({
      tag: "¿Qué veo hoy?",
      summary: "Elegir qué ver según 3 respuestas",
      description:
        "F10, DF54 y DF70. Un título **principal** y hasta 3 **alternativas** del catálogo (activos, con póster, ya estrenados y con votos suficientes). No guarda nada. **Tiene azar:** entre los mejores candidatos se elige con peso, así que dos pedidos iguales pueden dar otro principal (no más de 2 del mismo decenio). " +
        "**Ánimo** (`mood`, alcanza con uno de los géneros): `reir` = comedia; `emocionarme` = drama o romance; `accion` = acción, aventura, bélico o western; `intriga` = suspenso, misterio, crimen o terror; `otro_mundo` = ciencia ficción o fantasía. " +
        "**Tiempo** (`time`): en películas, `corto` hasta 105 min, `normal` 106 a 135 y `largo` más de 135; en series, `corto` 1 temporada, `normal` 2 o 3 y `largo` 4 o más. " +
        'De lo que cumple se toman los 150 de mejor puntaje y se puntúan contra tus gustos (con sesión: lo parecido a lo que te gustó suma y lo parecido a lo que calificaste mal resta; sin lo que ya viste o calificaste); sin sesión o sin historial pesa solo la calidad. `meta.because` dice por qué se eligió el principal (por ejemplo "Porque te gustó Prisoners"). ' +
        "Si no llegan a 4, se completa aflojando de a un filtro: primero `time` y después `mood` (`meta.relaxed`). " +
        '**"Dame otra":** volvé a pedir con los ids ya mostrados en `exclude`.',
      auth: "optional",
      parameters: zodToQueryParams(quizQuerySchema, {
        type: "¿Película o serie?",
        mood: "¿Qué ganas tenés?",
        time: "¿Cuánto tiempo tenés?",
        exclude: `Ids de títulos que no tienen que venir, separados por coma (hasta ${SWIPE_EXCLUDE_MAX})`,
      }),
      responses: {
        200: {
          ...ok("El principal y las alternativas", ref("QuizPick")),
          examples: {
            "application/json": {
              data: {
                main: cardExample({ genre: "comedia", runtimeMinutes: 98, seasonsCount: null }),
                alternatives: [
                  cardExample({ genre: "comedia", runtimeMinutes: 101, seasonsCount: null }),
                ],
              },
              meta: {
                exact: 2,
                relaxed: [],
                basedOn: { genres: ["comedia"] },
                because: {
                  titleId: "6b0098c10b311b1734876b55",
                  title: "Intriga",
                  source: "rated",
                  text: "Porque te gustó Intriga",
                },
              },
            },
          },
        },
        ...otherErrors(400),
      },
    }),
  },
};

const homePaths = {
  "/api/inicio/estrenos": {
    get: op({
      tag: "Inicio",
      summary: "Estrenos populares (carrusel grande)",
      description:
        "F9, DF47. Lo más popular de TMDB entre lo **estrenado en los últimos 90 días** (películas por fecha de estreno, series por primera emisión), en es-MX, **intercalando** película y serie. Sin contenido adulto ni títulos sin imagen de fondo o sin sinopsis. " +
        "Si en 90 días no se llega a 6, el rango se amplía a 180 y a 365. Lo que no está en el catálogo **se importa** (carga bajo demanda); los títulos dados de baja no salen. " +
        "La lista se guarda **en memoria 1 hora** por `type`. " +
        '**Respaldo:** si TMDB falla o tarda más de 8 s, responde igual 200 con las **destacadas** (`featured`, por puntaje) y `meta.source = "featured"` (se reintenta al minuto); si no, `"tmdb"`. `data` puede venir vacío si no hay destacadas.',
      parameters: zodToQueryParams(releasesQuerySchema, {
        type: "all (intercala), solo películas (movie) o solo series (series)",
        limit: "Cuántos títulos traer (1 a 10; por defecto 6)",
      }),
      responses: {
        200: {
          ...ok("Tarjetas del carrusel, de estrenos o de respaldo", ref("HomeCarousel")),
          examples: {
            "application/json": {
              data: [
                cardExample({}),
                cardExample({
                  id: "665f1c2ab1d4e8a9f0c12346",
                  title: "VisionQuest",
                  type: "series",
                  genre: "ciencia_ficcion",
                  overview: "Visión intenta recuperar sus recuerdos y descubrir quién es ahora…",
                  tmdbRating: 8.2,
                }),
              ],
              meta: { source: "tmdb" },
            },
          },
        },
        ...otherErrors(400),
      },
    }),
  },
  "/api/inicio/tmdb-tendencias": {
    get: op({
      tag: "Inicio",
      summary: "Tendencias de la semana",
      description:
        'F9, DF46 y DF48. Fuente de la sección **"Tendencias de la semana"** del inicio, que la pide con `window=week`. Lo que es tendencia en TMDB en la semana (`week`) o en el día (`day`, el valor por defecto si no se manda `window`), en es-MX y en el orden de TMDB. Lo que no está en el catálogo **se importa** (carga bajo demanda); los títulos dados de baja no salen. ' +
        "La lista se guarda **en memoria 1 hora** por `window` y `type`. " +
        '**Respaldo:** si TMDB falla o tarda más de 8 s, responde igual 200 con las **destacadas** (`featured`, por puntaje) y `meta.source = "featured"` (se reintenta al minuto); con TMDB, `"tmdb"`. `data` puede venir vacío si no hay destacadas.',
      parameters: zodToQueryParams(tmdbTrendingQuerySchema, {
        window: "day = hoy; week = esta semana",
        type: "all, solo películas (movie) o solo series (series)",
        limit: "Cuántos títulos traer (1 a 20)",
      }),
      responses: {
        200: {
          ...ok("Tarjetas de tendencias o de respaldo", ref("HomeCarousel")),
          examples: {
            "application/json": {
              data: [
                {
                  id: "665f1c2ab1d4e8a9f0c12345",
                  title: "El Padrino",
                  year: 1972,
                  type: "movie",
                  genre: "drama",
                  posterUrl: "https://image.tmdb.org/t/p/w500/ejemplo.jpg",
                  backdropUrl: "https://image.tmdb.org/t/p/w1280/ejemplo.jpg",
                  overview:
                    "Don Vito Corleone es el patriarca de una de las familias más poderosas de Nueva York…",
                  tmdbRating: 8.7,
                },
              ],
              meta: { source: "tmdb" },
            },
          },
        },
        ...otherErrors(400),
      },
    }),
  },
  "/api/inicio/recomendados": {
    get: op({
      tag: "Inicio",
      summary: "Recomendado para vos",
      description:
        "F9, DF45 y DF70. Misma regla que el asistente, el Modo deslizar y ¿Qué veo hoy?: se arma el perfil de tus gustos (calificados con 4 o más, Me gusta, Quiero ver y títulos de tus listas; lo calificado con 2 o menos resta) y van primero los que más se parecen y que no viste (recomendadas de TMDB, director, palabras clave y géneros). Sin azar: el mismo historial da la misma lista. " +
        "`basedOn` dice en qué se basó; sin nada que sirva de base viene vacío y `data` son los mejor puntuados que no viste. El usuario sale de la sesión.",
      auth: "required",
      parameters: HOME_PARAMS,
      responses: {
        200: homeOk("Títulos recomendados", "HomeRecommended", {
          basedOn: { titles: ["Breaking Bad"], genres: ["drama", "crimen"] },
        }),
        ...otherErrors(400, 401),
      },
    }),
  },
  "/api/inicio/tendencias": {
    get: op({
      tag: "Inicio",
      summary: "Tendencias en CineBox (últimos 7 días)",
      description:
        "F9, DF45. Aggregation sobre las calificaciones **con puntaje**, visibles y creadas o cambiadas en los últimos 7 días: ordena los títulos activos por **cuántas personas** los puntuaron (varias temporadas cuentan una vez) y, a igualdad, por el promedio. " +
        "Si no alcanza para `limit`, **completa detrás con los mejor puntuados de TMDB** sin repetir: `meta.fromRatings` dice cuántos salen de la semana y `meta.filled` cuántos son relleno.",
      parameters: HOME_PARAMS,
      responses: {
        200: homeOk("Títulos en tendencia", "HomeTrending", {
          meta: { days: 7, fromRatings: 1, filled: 0 },
        }),
        ...otherErrors(400),
      },
    }),
  },
  "/api/inicio/populares": {
    get: op({
      tag: "Inicio",
      summary: "Populares",
      description:
        "F9, DF45. Títulos activos ordenados por la popularidad de TMDB **guardada en la base** (la escriben el import y `npm run resync:tmdb`): no llama a TMDB. Los que no la tienen (manuales) quedan al final, por puntaje. " +
        "TMDB mide películas y series con escalas distintas, así que **sin `type` se intercalan** (película, serie, película…).",
      parameters: HOME_PARAMS,
      responses: { 200: homeOk("Títulos populares", "HomeSection"), ...otherErrors(400) },
    }),
  },
};

// ---- Comunidad (DF72): todo público y de solo lectura ----
const PRIVACY_NOTE =
  "**Privacidad:** el usuario sale solo con `id`, `name`, `username` (sin @), `image` y `level`. Nunca el email, el rol ni las sesiones; no entran listas privadas ni usuarios eliminados o dados de baja.";

const communityUserExample = {
  id: "665f1c2ab1d4e8a9f0c11111",
  name: "Ana Pérez",
  username: "anaperez",
  image: "https://pub-ejemplo.r2.dev/avatars/665f1c2ab1d4e8a9f0c11111/foto.webp",
  level: { key: "cinefilo", name: "Cinéfilo" },
};
const communityTitleExample = {
  id: "665f1c2ab1d4e8a9f0c12345",
  title: "El Padrino",
  posterUrl: "https://image.tmdb.org/t/p/w500/ejemplo.jpg",
  year: 1972,
  type: "movie",
};
const communityReviewExample = {
  id: "665f1c2ab1d4e8a9f0c22222",
  score: 4.5,
  text: "Una obra maestra: cada escena está cuidada y el final todavía me da escalofríos.",
  truncated: false,
  hasSpoilers: false,
  season: null,
  createdAt: "2026-12-05T18:30:00.000Z",
  title: communityTitleExample,
};
const communityListExample = {
  id: "665f1c2ab1d4e8a9f0c33333",
  name: "Clásicos de mafia",
  description: "Para ver con tiempo y a oscuras",
  updatedAt: "2026-12-04T10:00:00.000Z",
  itemsCount: 8,
  posters: ["https://image.tmdb.org/t/p/w500/ejemplo.jpg"],
  owner: {
    id: communityUserExample.id,
    name: communityUserExample.name,
    username: communityUserExample.username,
    image: communityUserExample.image,
  },
};
const communityCriticExample = {
  ...communityUserExample,
  counts: { watched: 42, reviews: 11, lists: 2 },
};

const meta = (total: number) => ({ total, page: 1, limit: 12, totalPages: Math.ceil(total / 12) });

const communityPaths = {
  "/api/comunidad/resenas": {
    get: op({
      tag: "Comunidad",
      summary: "Reseñas recientes de la comunidad",
      description:
        "F11, DF72. Calificaciones **con texto**, de la más nueva a la más vieja, de usuarios activos y de títulos activos. El texto se recorta a 280 caracteres (`truncated: true`; el entero está en el detalle del título) y `hasSpoilers` avisa si hay que taparlo. Filtro opcional `type`. Paginado con `page` y `limit` (hasta 50, 12 por defecto), como el resto de los listados. " +
        PRIVACY_NOTE,
      parameters: zodToQueryParams(communityReviewsQuerySchema, {
        page: "Página (desde 1)",
        limit: "Reseñas por página (1 a 50)",
        type: "Solo reseñas de películas (movie) o de series (series)",
      }),
      responses: {
        200: {
          ...ok("Una página de reseñas", ref("CommunityReviewsPage")),
          examples: {
            "application/json": {
              data: [{ ...communityReviewExample, author: communityUserExample }],
              meta: meta(1),
            },
          },
        },
        ...otherErrors(400),
      },
    }),
  },
  "/api/comunidad/listas": {
    get: op({
      tag: "Comunidad",
      summary: "Listas públicas destacadas",
      description:
        "F11, DF72. Solo listas **públicas y activas** con al menos un título visible, ordenadas por **cantidad de títulos** (los dados de baja no cuentan) y, a igualdad, por la **última vez que se tocaron**. Cada una trae su dueño, `itemsCount` y hasta 4 pósters (lo mismo que `GET /api/listas`). Las privadas nunca. " +
        PRIVACY_NOTE,
      parameters: zodToQueryParams(communityListsQuerySchema, {
        page: "Página (desde 1)",
        limit: "Listas por página (1 a 50)",
      }),
      responses: {
        200: {
          ...ok("Una página de listas", ref("CommunityListsPage")),
          examples: { "application/json": { data: [communityListExample], meta: meta(1) } },
        },
        ...otherErrors(400),
      },
    }),
  },
  "/api/comunidad/criticos": {
    get: op({
      tag: "Comunidad",
      summary: "Ranking de críticos",
      description:
        "F11, DF72. Usuarios con **al menos una reseña pública**, ordenados por **nivel** (DF41 y DF77: del más alto, Leyenda del cineclub, al más bajo, Espectador), después por **cantidad de reseñas**, luego por títulos vistos. Top 10 por defecto, hasta 20 con `limit`. Cada uno trae sus contadores (`watched`, `reviews`, `lists` públicas). " +
        PRIVACY_NOTE,
      parameters: zodToQueryParams(communityCriticsQuerySchema, {
        limit: "Cuántos críticos traer (1 a 20)",
      }),
      responses: {
        200: {
          ...ok("El ranking", ref("CommunityCritics")),
          examples: { "application/json": { data: [communityCriticExample] } },
        },
        ...otherErrors(400),
      },
    }),
  },
  "/api/comunidad/usuarios/{id}": {
    get: op({
      tag: "Comunidad",
      summary: "Perfil público de un usuario",
      description:
        "F11, DF72. Nombre, @usuario, foto, nivel, fecha de alta, contadores (`watched`, `reviews`, `lists` públicas), sus **últimas 10 reseñas** y sus **listas públicas** (hasta 12). **404** si no existe, se eliminó o está dado de baja (el mismo mensaje en los tres casos). " +
        PRIVACY_NOTE,
      parameters: [
        pathParam(
          "id",
          "Id del usuario (el `id` que traen `author`, `owner` o los críticos). Probá con uno real de `GET /api/comunidad/criticos`",
          { example: communityUserExample.id },
        ),
      ],
      responses: {
        200: {
          ...ok("El perfil público", ref("CommunityProfileResponse")),
          examples: {
            "application/json": {
              data: {
                ...communityUserExample,
                memberSince: "2026-11-20T00:08:11.247Z",
                counts: communityCriticExample.counts,
                reviews: [communityReviewExample],
                lists: [
                  {
                    id: communityListExample.id,
                    name: communityListExample.name,
                    description: communityListExample.description,
                    updatedAt: communityListExample.updatedAt,
                    itemsCount: communityListExample.itemsCount,
                    posters: communityListExample.posters,
                  },
                ],
              },
            },
          },
        },
        ...communityErrors([400, "Id con caracteres no válidos", "El id no es válido"], 404),
      },
    }),
  },
  "/api/inicio/comunidad": {
    get: op({
      tag: "Comunidad",
      summary: "Resumen de la comunidad para el inicio",
      description:
        "F11, DF72. En **un solo pedido**: las 6 reseñas más recientes, las 4 listas destacadas y los 5 primeros críticos (las mismas reglas que los tres listados de `/api/comunidad`). Sin parámetros. " +
        PRIVACY_NOTE,
      responses: {
        200: {
          ...ok("El resumen", ref("CommunityHome")),
          examples: {
            "application/json": {
              data: {
                reviews: [{ ...communityReviewExample, author: communityUserExample }],
                lists: [communityListExample],
                critics: [communityCriticExample],
              },
            },
          },
        },
      },
    }),
  },
};

// ---- Perfil y sistema ----
const miscPaths = {
  "/api/perfil/contrasena": {
    post: op({
      tag: "Perfil",
      summary: "Agregar email y contraseña a una cuenta social",
      description:
        "Para quien entró con GitHub o Google: después puede entrar también con su email.",
      auth: "required",
      parameters: [body(zodToSwagger(setPasswordSchema))],
      responses: {
        204: ok("Contraseña agregada"),
        ...otherErrors(
          [
            400,
            'Zod (8 a 128 caracteres), o la cuenta ya tiene contraseña ("Tu cuenta ya tiene email y contraseña")',
          ],
          401,
        ),
      },
    }),
  },
  "/api/perfil/resumen": {
    get: op({
      tag: "Perfil",
      summary: "Resumen de mi perfil: contadores y nivel",
      description:
        "F7, DF41. Lo que arma el encabezado de `/perfil` en una sola llamada: desde cuándo es miembro, los contadores y el nivel. " +
        "Todo se calcula con calificaciones y listas que ya existen, solo de títulos activos. " +
        "El nivel sale de los **títulos vistos**: Espectador (0), Espectador curioso (10), Aficionado (50), Entusiasta (100), Crítico (200), Experto (350), Cinéfilo (550), Cinéfilo experimentado (800), Cinéfilo veterano (1200) y Leyenda del cineclub (1800).",
      auth: "required",
      responses: { 200: ok("Resumen del perfil", ref("ProfileSummary")), ...otherErrors(401, 404) },
    }),
  },
  "/api/perfil/avatar": {
    post: op({
      tag: "Perfil",
      summary: "Subir o cambiar mi foto de perfil",
      description:
        "F7, DF38. `multipart/form-data` con la imagen en el campo `avatar`: JPG, PNG o WEBP (se verifica por el contenido, no solo por la extensión), de hasta 2 MB. " +
        "Se sube a Cloudflare R2 con la clave `avatars/<userId>/<uuid>.<ext>` y en la base se guarda **solo la URL pública** (`user.image`). " +
        "Si la foto anterior era nuestra, se borra de R2; una de Google o GitHub no se toca.",
      auth: "required",
      consumes: ["multipart/form-data"],
      parameters: [
        {
          name: "avatar",
          in: "formData",
          type: "file",
          required: true,
          description: "La imagen (JPG, PNG o WEBP, máx. 2 MB)",
        },
      ],
      responses: {
        200: ok("Foto guardada: el usuario con la URL nueva en `image`", ref("User")),
        ...otherErrors(
          [
            400,
            "Falta el archivo, pesa más de 2 MB, no es JPG / PNG / WEBP o el multipart no es válido",
            "La imagen no puede pesar más de 2 MB",
          ],
          401,
          503,
        ),
      },
    }),
    delete: op({
      tag: "Perfil",
      summary: "Quitar mi foto de perfil",
      description:
        "Deja `user.image` en null (el front vuelve a mostrar la inicial, DF33). Si la foto era nuestra, se borra de R2; una de Google o GitHub solo se desvincula. Sin foto, 204 igual.",
      auth: "required",
      responses: { 204: ok("Foto quitada"), ...otherErrors(401) },
    }),
  },
  "/api/config": {
    get: op({
      tag: "Sistema",
      summary: "Configuración pública para el front",
      responses: {
        200: ok("Qué login social está habilitado", {
          type: "object",
          properties: { googleEnabled: { type: "boolean" } },
        }),
      },
    }),
  },
  "/api/docs/swagger.json": {
    get: op({
      tag: "Sistema",
      summary: "Esta especificación (Swagger 2.0 en JSON)",
      description: "La interfaz está en `/api/docs`; esta es la misma documentación en JSON.",
      responses: { 200: ok("Especificación Swagger 2.0", { type: "object" }) },
    }),
  },
  "/health": {
    get: op({
      tag: "Sistema",
      summary: "Healthcheck del servidor",
      responses: {
        200: ok("Servidor arriba", {
          type: "object",
          properties: {
            status: { type: "string", example: "ok" },
            uptimeSeconds: { type: "number" },
            timestamp: { type: "string", format: "date-time" },
          },
        }),
      },
    }),
  },
};

// ---- Better Auth (/api/auth/*) ----
// Los maneja Better Auth, no nuestro código: sus errores son { code, message } (AuthError). Acá van los que usa la
// app, con los códigos y mensajes reales (probados contra el server). Los endpoints de Better Auth que devuelven o
// piden tokens de sesión (list-sessions, admin/list-user-sessions, admin/revoke-user-session(s)) están bloqueados
// por el hook user-management-guard (403 USE_SESSIONS_API) y no se documentan: se usa /api/sesiones.
const obj = (
  properties: Record<string, SwaggerSchema>,
  required: string[] = [],
): SwaggerSchema => ({
  type: "object",
  properties,
  ...(required.length ? { required } : {}),
});
const s = (example?: string, extra: SwaggerSchema = {}): SwaggerSchema => ({
  type: "string",
  ...(example ? { example } : {}),
  ...extra,
});

// [código HTTP, descripción, code, message]; sin code ni message = respuesta sin body.
type AuthErrorSpec = [number, string] | [number, string, string, string];
const authErrors = (...specs: AuthErrorSpec[]): Record<string, SwaggerSchema> =>
  Object.fromEntries(
    specs.map(([status, description, code, message]) => [
      String(status),
      code
        ? {
            description,
            schema: ref("AuthError"),
            examples: { "application/json": { code, message } },
          }
        : { description },
    ]),
  );

const NO_SESSION: AuthErrorSpec = [401, "Sin sesión", "UNAUTHORIZED", "Unauthorized"];
const NO_SESSION_ADMIN: AuthErrorSpec = [401, "Sin sesión (sin body)"];
const ADMIN_TARGET_403 = (userCode: string, userMessage: string): AuthErrorSpec => [
  403,
  `Un admin sobre un admin o superadmin (\`CANNOT_MANAGE_ADMINS\`), o un \`user\` (\`${userCode}\`: "${userMessage}")`,
  "CANNOT_MANAGE_ADMINS",
  "Un administrador solo puede gestionar usuarios con rol usuario",
];
const USER_404: AuthErrorSpec = [404, "El usuario no existe", "USER_NOT_FOUND", "User not found"];

const userIdBody = body(obj({ userId: s() }, ["userId"]));
const userResponse = obj({ user: ref("User") });
const successResponse = obj({ success: { type: "boolean", example: true } });
const ADMIN_ONLY_USER =
  "Un admin solo puede hacerlo sobre usuarios con rol `user` (hook `user-management-guard`, 403); el superadmin, sobre todos.";

const authPaths = {
  "/api/auth/sign-up/email": {
    post: op({
      tag: "Autenticación",
      summary: "Registro con email y contraseña",
      description:
        "Crea el usuario con rol `user` y **deja la sesión iniciada: setea la cookie** de sesión. `username`, `firstName` y `lastName` son opcionales para Better Auth; el formulario del front los manda siempre.",
      parameters: [
        body(
          obj(
            {
              name: s("Ana Pérez"),
              email: s("ana@example.com", { format: "email" }),
              password: s("Clave12345", { minLength: 8, maxLength: 128 }),
              username: s("ana", { minLength: 3, maxLength: 30, pattern: "^[a-zA-Z0-9_.]+$" }),
              firstName: s("Ana"),
              lastName: s("Pérez"),
            },
            ["name", "email", "password"],
          ),
        ),
      ],
      responses: {
        200: ok("Registrado", obj({ token: s(), user: ref("User") })),
        ...authErrors(
          [
            400,
            "Datos inválidos (ej.: contraseña corta) o username repetido (`USERNAME_IS_ALREADY_TAKEN`)",
            "PASSWORD_TOO_SHORT",
            "Password too short",
          ],
          [
            422,
            "El email ya existe",
            "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL",
            "User already exists. Use another email.",
          ],
        ),
      },
    }),
  },
  "/api/auth/sign-in/email": {
    post: op({
      tag: "Autenticación",
      summary: "Iniciar sesión con email y contraseña",
      description:
        'Setea la cookie de sesión (`Set-Cookie`): después, "Try it out" en los endpoints con candado ya la manda solo.',
      parameters: [
        body(
          obj(
            {
              email: s("ana@example.com", { format: "email" }),
              password: s("Clave12345"),
              rememberMe: { type: "boolean" },
            },
            ["email", "password"],
          ),
        ),
      ],
      responses: {
        200: ok(
          "Sesión iniciada",
          obj({ redirect: { type: "boolean" }, token: s(), user: ref("User") }),
        ),
        ...authErrors(
          [
            401,
            "Email o contraseña incorrectos",
            "INVALID_EMAIL_OR_PASSWORD",
            "Invalid email or password",
          ],
          [
            403,
            "Usuario dado de baja",
            "BANNED_USER",
            "You have been banned from this application. Please contact support if you believe this is an error.",
          ],
        ),
      },
    }),
  },
  "/api/auth/sign-in/social": {
    post: op({
      tag: "Autenticación",
      summary: "Iniciar sesión con GitHub o Google (inicio del flujo OAuth)",
      description:
        "Primer paso del login social: devuelve la URL de autorización del proveedor (Google o GitHub); el front manda al navegador ahí y el proveedor vuelve por `GET /api/auth/callback/{provider}`. **No usa cookie** (todavía no hay sesión); la cookie se setea en el callback. Google es opcional: si no está configurado en el servidor, 404 `PROVIDER_NOT_FOUND` (`GET /api/config` dice cuál está habilitado).",
      parameters: [
        body(
          obj(
            {
              provider: s("google", { enum: ["github", "google"] }),
              callbackURL: s("/titulos"),
              errorCallbackURL: s("/login"),
            },
            ["provider"],
          ),
        ),
      ],
      responses: {
        200: ok("URL del proveedor", obj({ url: s(), redirect: { type: "boolean" } })),
        ...authErrors([404, "Proveedor no habilitado", "PROVIDER_NOT_FOUND", "Provider not found"]),
      },
    }),
  },
  "/api/auth/callback/{provider}": {
    get: op({
      tag: "Autenticación",
      summary: "Vuelta del login social (callback de OAuth)",
      description:
        'Segundo paso del login social. La llama el proveedor al redirigir al navegador, no el front: no se prueba con "Try it out" (`code` y `state` los genera el proveedor). Crea o une la cuenta, **setea la cookie** de sesión y redirige (302) al `callbackURL` que se mandó en el inicio del flujo; si algo falla redirige a `errorCallbackURL` con `?error=<código>`.',
      parameters: [
        pathParam("provider", "Proveedor", { enum: ["github", "google"] }),
        {
          name: "code",
          in: "query",
          type: "string",
          description: "Código de autorización que manda el proveedor",
        },
        {
          name: "state",
          in: "query",
          type: "string",
          description: "Valor anti-CSRF que armó Better Auth en el inicio del flujo",
        },
        {
          name: "error",
          in: "query",
          type: "string",
          description: "Código de error del proveedor si el usuario canceló",
        },
      ],
      responses: { 302: ok("Redirige al front (con `?error=` si algo falló)") },
    }),
  },
  "/api/auth/sign-out": {
    post: op({
      tag: "Autenticación",
      summary: "Cerrar sesión",
      description: "Borra la sesión actual y la cookie. Sin sesión también responde 200.",
      auth: "optional",
      responses: { 200: ok("Sesión cerrada", obj({ success: { type: "boolean" } })) },
    }),
  },
  "/api/auth/get-session": {
    get: op({
      tag: "Autenticación",
      summary: "Sesión actual",
      description:
        "La usa el front (`useSession`). Es la única respuesta que incluye un token: el de la propia sesión actual.",
      auth: "optional",
      responses: {
        200: ok(
          "Sesión y usuario, o null sin sesión",
          obj({ session: ref("AuthSession"), user: ref("User") }),
        ),
      },
    }),
  },
  "/api/auth/update-user": {
    post: op({
      tag: "Autenticación",
      summary: "Editar mi perfil",
      description:
        "La foto (`image`) no se cambia por acá: 400 `USE_AVATAR_API`, se usa `/api/perfil/avatar` (DF38).",
      auth: "required",
      parameters: [body(obj({ name: s(), username: s(), firstName: s(), lastName: s() }))],
      responses: {
        200: ok("Actualizado", obj({ status: { type: "boolean" } })),
        ...authErrors(
          [
            400,
            "Datos inválidos, username repetido o se mandó `image` (`USE_AVATAR_API`)",
            "USERNAME_IS_ALREADY_TAKEN",
            "Username is already taken. Please try another.",
          ],
          NO_SESSION,
        ),
      },
    }),
  },
  "/api/auth/change-password": {
    post: op({
      tag: "Autenticación",
      summary: "Cambiar mi contraseña",
      description:
        "Para cuentas con contraseña (las de GitHub o Google que nunca la crearon la definen en `/api/perfil/contrasena`). Con `revokeOtherSessions: true` cierra las sesiones de los otros dispositivos y deja una sesión nueva en este (**setea la cookie**).",
      auth: "required",
      parameters: [
        body(
          obj(
            {
              currentPassword: s("Clave12345"),
              newPassword: s("NuevaClave123", { minLength: 8, maxLength: 128 }),
              revokeOtherSessions: { type: "boolean", example: true },
            },
            ["currentPassword", "newPassword"],
          ),
        ),
      ],
      responses: {
        200: ok("Contraseña cambiada", obj({ token: s(), user: ref("User") })),
        ...authErrors(
          [400, "La contraseña actual no es correcta", "INVALID_PASSWORD", "Invalid password"],
          NO_SESSION,
        ),
      },
    }),
  },
  "/api/auth/list-accounts": {
    get: op({
      tag: "Autenticación",
      summary: "Mis cuentas vinculadas (email, GitHub, Google)",
      auth: "required",
      responses: {
        200: ok("Cuentas", {
          type: "array",
          items: obj({
            id: s(),
            providerId: s("github"),
            accountId: s(),
            createdAt: s(undefined, { format: "date-time" }),
          }),
        }),
        ...authErrors(NO_SESSION),
      },
    }),
  },
  "/api/auth/link-social": {
    post: op({
      tag: "Autenticación",
      summary: "Vincular GitHub o Google a mi cuenta",
      auth: "required",
      parameters: [
        body(
          obj(
            { provider: s(undefined, { enum: ["github", "google"] }), callbackURL: s("/perfil") },
            ["provider"],
          ),
        ),
      ],
      responses: {
        200: ok("URL del proveedor", obj({ url: s(), redirect: { type: "boolean" } })),
        ...authErrors(NO_SESSION),
      },
    }),
  },
  "/api/auth/ok": {
    get: op({
      tag: "Autenticación",
      summary: "Healthcheck de Better Auth",
      responses: {
        200: ok("Better Auth responde", obj({ ok: { type: "boolean", example: true } })),
      },
    }),
  },
  "/api/auth/admin/list-users": {
    get: op({
      tag: "Administración de usuarios",
      summary: "Listar usuarios",
      description:
        "Admin y superadmin. El panel del admin filtra los superadmin con `filterField=role&filterOperator=ne&filterValue=superadmin`.",
      auth: "required",
      parameters: [
        { name: "limit", in: "query", type: "integer" },
        { name: "offset", in: "query", type: "integer" },
        { name: "searchValue", in: "query", type: "string" },
        { name: "searchField", in: "query", type: "string", enum: ["email", "name"] },
        {
          name: "searchOperator",
          in: "query",
          type: "string",
          enum: ["contains", "starts_with", "ends_with"],
        },
        { name: "sortBy", in: "query", type: "string", default: "createdAt" },
        { name: "sortDirection", in: "query", type: "string", enum: ["asc", "desc"] },
        { name: "filterField", in: "query", type: "string" },
        { name: "filterValue", in: "query", type: "string" },
        {
          name: "filterOperator",
          in: "query",
          type: "string",
          enum: ["eq", "ne", "lt", "lte", "gt", "gte", "contains"],
        },
      ],
      responses: {
        200: ok(
          "Usuarios",
          obj({
            users: { type: "array", items: ref("User") },
            total: { type: "integer" },
            limit: { type: "integer" },
            offset: { type: "integer" },
          }),
        ),
        ...authErrors(NO_SESSION_ADMIN, [
          403,
          "Rol `user`",
          "YOU_ARE_NOT_ALLOWED_TO_LIST_USERS",
          "You are not allowed to list users",
        ]),
      },
    }),
  },
  "/api/auth/admin/set-role": {
    post: op({
      tag: "Administración de usuarios",
      summary: "Cambiar el rol de un usuario",
      description: `Nadie se cambia su propio rol (400). Un admin solo puede ascender un \`user\` a \`admin\` (otro rol: 403 \`ADMIN_CAN_ONLY_PROMOTE_TO_ADMIN\`); el superadmin, cualquier cambio. ${ADMIN_ONLY_USER}`,
      auth: "required",
      parameters: [
        body(
          obj({ userId: s(), role: s(undefined, { enum: ["user", "admin", "superadmin"] }) }, [
            "userId",
            "role",
          ]),
        ),
      ],
      responses: {
        200: ok("Usuario actualizado", userResponse),
        ...authErrors(
          [400, "Su propio rol", "CANNOT_CHANGE_OWN_ROLE", "No podés cambiarte el rol a vos mismo"],
          NO_SESSION_ADMIN,
          ADMIN_TARGET_403(
            "YOU_ARE_NOT_ALLOWED_TO_CHANGE_USERS_ROLE",
            "You are not allowed to change users role",
          ),
        ),
      },
    }),
  },
  "/api/auth/admin/ban-user": {
    post: op({
      tag: "Administración de usuarios",
      summary: "Dar de baja a un usuario",
      description: `No puede iniciar sesión y se le cierran las sesiones. ${ADMIN_ONLY_USER}`,
      auth: "required",
      parameters: [
        body(
          obj(
            {
              userId: s(),
              banReason: s(),
              banExpiresIn: { type: "integer", description: "Segundos; sin esto, indefinido" },
            },
            ["userId"],
          ),
        ),
      ],
      responses: {
        200: ok("Usuario dado de baja", userResponse),
        ...authErrors(
          [400, "A sí mismo", "YOU_CANNOT_BAN_YOURSELF", "You cannot ban yourself"],
          NO_SESSION_ADMIN,
          ADMIN_TARGET_403("YOU_ARE_NOT_ALLOWED_TO_BAN_USERS", "You are not allowed to ban users"),
          USER_404,
        ),
      },
    }),
  },
  "/api/auth/admin/unban-user": {
    post: op({
      tag: "Administración de usuarios",
      summary: "Reactivar a un usuario",
      description: ADMIN_ONLY_USER,
      auth: "required",
      parameters: [userIdBody],
      responses: {
        200: ok("Usuario reactivado", userResponse),
        ...authErrors(
          NO_SESSION_ADMIN,
          ADMIN_TARGET_403("YOU_ARE_NOT_ALLOWED_TO_BAN_USERS", "You are not allowed to ban users"),
        ),
      },
    }),
  },
  "/api/auth/admin/remove-user": {
    post: op({
      tag: "Administración de usuarios",
      summary: "Eliminar a un usuario (definitivo)",
      description: `Borra el usuario, sus sesiones y cuentas, y sus listas privadas. Sus calificaciones y listas públicas quedan como "Usuario eliminado" (DF36). ${ADMIN_ONLY_USER}`,
      auth: "required",
      parameters: [userIdBody],
      responses: {
        200: ok("Eliminado", successResponse),
        ...authErrors(
          [400, "A sí mismo", "YOU_CANNOT_REMOVE_YOURSELF", "You cannot remove yourself"],
          NO_SESSION_ADMIN,
          ADMIN_TARGET_403(
            "YOU_ARE_NOT_ALLOWED_TO_DELETE_USERS",
            "You are not allowed to delete users",
          ),
          USER_404,
        ),
      },
    }),
  },
};

export const swaggerSpec = {
  swagger: "2.0",
  info: {
    title: "CineBox API",
    version: "1.0.0",
    description: [
      "API REST de CineBox (TP Final de Metodologías y Desarrollos Web, UAI): títulos, calificaciones y listas.",
      "",
      '**Sesión:** la maneja Better Auth con una cookie. Abrí esta página desde la URL del **front** (en local `http://localhost:5173/api/docs`, en producción `https://tp2-peliculas.onrender.com/api/docs`) e iniciá sesión en la app o con `POST /api/auth/sign-in/email` acá mismo: el navegador manda la cookie solo en cada "Try it out".',
      "",
      "**Errores:** nuestra API responde `{ success: false, error: { message, details? } }`; Better Auth (`/api/auth/*`), `{ code, message }`.",
      "",
      "**Listados:** `{ data, meta }` con `meta = { total, page, limit, totalPages }`.",
      "",
      "**Sesiones:** se ven y se cierran por `/api/sesiones` (las propias y, para el admin, las de otro usuario), sin tokens. Los endpoints de Better Auth que exponen tokens (`/api/auth/list-sessions`, `/api/auth/admin/list-user-sessions`, `revoke-user-session` y `revoke-user-sessions`) están bloqueados: 403 `USE_SESSIONS_API`.",
    ].join("\n"),
  },
  basePath: "/",
  consumes: ["application/json"],
  produces: ["application/json"],
  securityDefinitions: {
    cookieAuth: {
      type: "apiKey",
      in: "header",
      name: "Cookie",
      description:
        "Cookie de sesión de Better Auth (`better-auth.session_token`; en producción `__Secure-better-auth.session_token`). El navegador no deja escribir este header a mano: se manda sola si iniciaste sesión en el mismo dominio.",
    },
  },
  tags: [
    { name: "Títulos", description: "Modelo 1: películas y series (TMDB y altas manuales)" },
    {
      name: "Calificaciones",
      description: "Modelo 2: puntaje, La vi, Me gusta, Para ver y reseñas",
    },
    { name: "Listas", description: "Modelo 3: listas públicas y privadas de títulos" },
    {
      name: "Inicio",
      description:
        "Secciones de la home (F9). Las destacadas (featured) son el respaldo de los estrenos y de las tendencias de la semana",
    },
    {
      name: "Deslizar",
      description:
        "Modo deslizar (F10): el mazo de tarjetas. Las marcas se guardan como calificaciones",
    },
    { name: "¿Qué veo hoy?", description: "El cuestionario de 3 preguntas (F10). No guarda nada" },
    {
      name: "Comunidad",
      description:
        "Reseñas recientes, listas destacadas, ranking de críticos y perfiles públicos (DF72). Todo público y de solo lectura; nunca devuelve email, rol ni listas privadas",
    },
    { name: "TMDB", description: "Búsqueda e import desde The Movie Database" },
    {
      name: "Sesiones",
      description: "Las propias y, para el admin, las de otro usuario (F6). Sin tokens",
    },
    { name: "Perfil" },
    {
      name: "Agente",
      description: "Asistente conversacional con Groq y herramientas sobre nuestra base (F8)",
    },
    {
      name: "Autenticación",
      description:
        "Registro, login (email y Google/GitHub), logout, sesión y cambio de contraseña. Estos endpoints (`/api/auth/*`) los maneja **Better Auth**, no un controlador propio: sus errores son `{ code, message }`.",
    },
    {
      name: "Administración de usuarios",
      description: "Plugin admin de Better Auth: usuarios y roles",
    },
    { name: "Sistema" },
  ],
  paths: {
    ...titlesPaths,
    ...homePaths,
    ...swipePaths,
    ...quizPaths,
    ...ratingsPaths,
    ...listsPaths,
    ...communityPaths,
    ...tmdbPaths,
    ...sessionsPaths,
    ...agentPaths,
    ...miscPaths,
    ...authPaths,
  },
  definitions,
};
