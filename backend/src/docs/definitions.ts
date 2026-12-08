// Los errores no llevan ejemplo acá: cada respuesta de error de swagger.ts trae el suyo, con el mensaje real de ese
// código (así un 401 no muestra un error de validación).
// Modelos de RESPUESTA de la documentación Swagger (las "definitions" de Swagger 2.0). Los campos que manda el
// cliente salen de los mismos schemas de Zod del body (zodToSwagger), así no se desfasan; acá se les suman los que
// pone el servidor (_id, active, deletedAt, fechas, autor o dueño). Las respuestas que no tienen schema de Zod
// (resumen de la comunidad, sesiones, búsqueda de TMDB, Better Auth) se describen a mano.
import { SwaggerSchema, zodToSwagger } from "./zod-to-swagger.js";
import { createTitleSchema, TITLE_GENRES, TITLE_TYPES } from "../schemas/title.schema.js";
import { upsertRatingSchema } from "../schemas/rating.schema.js";
import { createListSchema } from "../schemas/list.schema.js";

export const ref = (name: string): SwaggerSchema => ({ $ref: `#/definitions/${name}` });

const str = (description?: string, extra: SwaggerSchema = {}): SwaggerSchema => ({
  type: "string",
  ...(description ? { description } : {}),
  ...extra,
});
const nullableStr = (description?: string): SwaggerSchema =>
  str(description, { "x-nullable": true });
const int = (description?: string): SwaggerSchema => ({
  type: "integer",
  ...(description ? { description } : {}),
});
const bool = (description?: string): SwaggerSchema => ({
  type: "boolean",
  ...(description ? { description } : {}),
});
const dateTime = (description?: string, nullable = false): SwaggerSchema => ({
  type: "string",
  format: "date-time",
  ...(description ? { description } : {}),
  ...(nullable ? { "x-nullable": true } : {}),
});
const objectId = (description = "Id de Mongo"): SwaggerSchema =>
  str(description, { example: "665f1c2ab1d4e8a9f0c12345" });

// Lo que el cliente manda (body de Zod) pasado a respuesta: sin "required" ni "additionalProperties", y las fechas
// AAAA-MM-DD vuelven como fecha ISO completa (Mongo las guarda como Date).
function fromBody(body: SwaggerSchema, omit: string[] = []): Record<string, SwaggerSchema> {
  const properties = { ...((body.properties ?? {}) as Record<string, SwaggerSchema>) };
  for (const key of omit) delete properties[key];
  for (const [key, property] of Object.entries(properties)) {
    if (property.format === "date") properties[key] = { ...property, format: "date-time" };
  }
  return properties;
}

const object = (
  properties: Record<string, SwaggerSchema>,
  description?: string,
): SwaggerSchema => ({
  type: "object",
  ...(description ? { description } : {}),
  properties,
});

// Baja lógica (DF27): todos los modelos la tienen igual.
const softDelete = {
  active: bool("false = dado de baja (baja lógica): oculto en lo público, restaurable"),
  deletedAt: dateTime("Cuándo se dio de baja; null si está activo", true),
  createdAt: dateTime(),
  updatedAt: dateTime(),
};

export const definitions: Record<string, SwaggerSchema> = {
  Error: object(
    {
      success: { type: "boolean", example: false },
      error: object({
        message: str("Mensaje en español para mostrar"),
        details: {
          type: "object",
          description:
            "Solo en los 400 de Zod: errores por campo (los que no son de un campo van en `_general`)",
          additionalProperties: { type: "array", items: { type: "string" } },
        },
      }),
    },
    "Formato único de error de la API (SPEC §4.3)",
  ),

  PaginationMeta: object({
    total: int("Cantidad total de resultados con esos filtros"),
    page: int("Página pedida (desde 1)"),
    limit: int("Resultados por página"),
    totalPages: int(),
  }),

  PublicUser: object(
    {
      id: str("Id del usuario de Better Auth"),
      name: nullableStr(
        'null si el usuario se eliminó (el front muestra "Usuario eliminado", DF36)',
      ),
      username: nullableStr("null si se eliminó o es una cuenta social sin username"),
      image: nullableStr("URL de la foto, si tiene"),
    },
    "Datos públicos del autor o dueño. Nunca el email ni el rol",
  ),

  Title: object({
    _id: objectId(),
    ...fromBody(zodToSwagger(createTitleSchema)),
    tmdbId: { type: "integer", "x-nullable": true, description: "null en las altas manuales" },
    createdBy: nullableStr("Id del admin que lo cargó; null si lo trajo el sistema desde TMDB"),
    providersAR: {
      type: "array",
      description: "Plataformas con suscripción en Argentina",
      items: object({
        name: str("Nombre de la plataforma", { example: "Netflix" }),
        logoUrl: str("Logo (w92 de TMDB)", {
          example: "https://image.tmdb.org/t/p/w92/pbpMk2JmcoNnQwx5JGpXngfoWtp.jpg",
        }),
        providerId: int(
          "Id de la plataforma en TMDB (DF74). Lo completa `npm run resync:tmdb`; los altas manuales y los títulos sin resincronizar no lo tienen",
        ),
        homepage: {
          type: "string",
          "x-nullable": true,
          description:
            "Home de la plataforma en Argentina (DF74), de la tabla `lib/streaming-platforms`. Solo lectura: se calcula a partir de `providerId`. null si la plataforma no está en la tabla o el título no tiene `providerId`. Es el respaldo del link: el que abre el título es `watchLink`",
          example: "https://www.netflix.com/ar/",
        },
      }),
    },
    watchLink: {
      type: "string",
      "x-nullable": true,
      description:
        'Página "dónde ver" de TMDB para Argentina (DF74): `results.AR.link` de `watch/providers`, ej. `https://www.themoviedb.org/movie/157336-interstellar/watch?locale=AR`. Desde ahí cada plataforma lleva directo al título. TMDB no da links directos por plataforma (los datos son de JustWatch). null si TMDB no tiene datos de Argentina o es un alta manual. Lo completa el import y `npm run resync:tmdb`; el PUT del admin no lo borra',
      example: "https://www.themoviedb.org/movie/157336-interstellar/watch?locale=AR",
    },
    popularity: {
      type: "number",
      description: "Popularidad de TMDB (solo lectura; los manuales no la tienen)",
    },
    tmdbVotes: {
      type: "integer",
      description: "Votos detrás de `tmdbRating` (solo lectura; DF63)",
      example: 36500,
    },
    certification: {
      type: "string",
      description:
        'Clasificación por edad tal como la da TMDB, de Argentina o, si no hay, de Estados Unidos (solo lectura; DF63). Ej.: "+13", "PG-13", "TV-14"',
      example: "PG-13",
    },
    minAge: {
      type: "integer",
      "x-nullable": true,
      description:
        "Edad mínima normalizada de `certification` (solo lectura; DF63): 0 (ATP, G, TV-Y), 7, 10 (PG), 13, 14, 16, 17 (R, TV-MA) o 18. null = sin clasificación",
      example: 13,
    },
    keywords: {
      type: "array",
      items: { type: "string" },
      description: "Palabras clave de la trama, en inglés, hasta 15 (solo lectura; DF63)",
      example: ["space", "time travel", "black hole"],
    },
    similarTmdbIds: {
      type: "array",
      items: { type: "integer" },
      description:
        "Ids de TMDB de los títulos parecidos (del mismo tipo), hasta 10 (solo lectura; DF63). Los completa `npm run resync:tmdb`",
      example: [157336, 27205],
    },
    alternativeTitles: {
      type: "array",
      items: { type: "string" },
      description:
        'Otros nombres del título (títulos alternativos de TMDB para US, GB, AR, MX y ES, sin repetir el título ni el original), hasta 10; solo lectura (DF68). Sirven para encontrarlo por nombre (`seven` → "Se7en"). Los completa `npm run resync:tmdb`',
      example: ["Seven"],
    },
    ...softDelete,
  }),

  TitleFilterOptions: object({
    genres: object(
      {
        movie: {
          type: "array",
          items: object({
            genre: str("Valor para `genre`", { enum: [...TITLE_GENRES] }),
            count: int("Títulos activos con ese género"),
          }),
          description: "Géneros de las películas, en el orden de nuestra lista",
        },
        series: {
          type: "array",
          items: object({
            genre: str("Valor para `genre`", { enum: [...TITLE_GENRES] }),
            count: int("Títulos activos con ese género"),
          }),
          description: "Géneros de las series",
        },
      },
      "Solo los que tienen al menos un título activo",
    ),
    years: object(
      {
        min: {
          type: "integer",
          "x-nullable": true,
          description: "Año del estreno más antiguo (null si no hay fechas)",
        },
        max: { type: "integer", "x-nullable": true, description: "Año del estreno más nuevo" },
      },
      "Rango para `yearFrom` y `yearTo`",
    ),
    providers: {
      type: "array",
      description: "Plataformas con suscripción en Argentina, las que más títulos tienen primero",
      items: object({
        provider: str("Valor para `provider` (el nombre exacto)"),
        logoUrl: nullableStr("Logo de la plataforma"),
        count: int("Títulos activos que están en esa plataforma"),
      }),
    },
  }),

  HomeCard: object({
    id: objectId("Id del título (para ir a /titulos/:id)"),
    title: str(),
    year: {
      type: "integer",
      "x-nullable": true,
      description: "Año de estreno; null si no se sabe",
    },
    type: str(undefined, { enum: [...TITLE_TYPES] }),
    genre: {
      type: "string",
      enum: [...TITLE_GENRES],
      "x-nullable": true,
      description: "Género principal; null si no tiene",
    },
    posterUrl: nullableStr(),
    backdropUrl: nullableStr(),
    overview: nullableStr("Sinopsis recortada a unos 200 caracteres"),
    tmdbRating: { type: "number", "x-nullable": true },
  }),

  HomeCarousel: object({
    data: { type: "array", items: ref("HomeCard") },
    meta: object({
      source: str(
        "tmdb = lista de TMDB (estrenos o tendencias); featured = respaldo con las destacadas",
        { enum: ["tmdb", "featured"] },
      ),
    }),
  }),

  QuizCard: {
    allOf: [
      ref("HomeCard"),
      object({
        runtimeMinutes: {
          type: "integer",
          "x-nullable": true,
          description: "Duración; en series, la de un episodio",
        },
        seasonsCount: {
          type: "integer",
          "x-nullable": true,
          description: "Temporadas; null en películas",
        },
      }),
    ],
  },

  QuizPick: object({
    data: object({
      main: {
        ...ref("QuizCard"),
        "x-nullable": true,
        description: "El elegido; null solo si no queda ningún título de ese tipo",
      },
      alternatives: { type: "array", items: ref("QuizCard"), description: "Hasta 3" },
    }),
    meta: object({
      exact: int("Cuántos de los devueltos cumplen las 3 respuestas (van primeros)"),
      relaxed: {
        type: "array",
        items: str(undefined, { enum: ["time", "mood"] }),
        description: "Qué se aflojó para completar",
      },
      basedOn: object({
        genres: {
          type: "array",
          items: str(undefined, { enum: [...TITLE_GENRES] }),
          description: "Géneros del principal que coinciden con tus gustos (con sesión)",
        },
      }),
      because: {
        ...object(
          {
            titleId: str("Id del título de tus gustos en el que se basa"),
            title: str("Su nombre"),
            source: str("De dónde viene esa semilla", {
              enum: ["rated", "liked", "watchlist", "list", "watched", "reviewed"],
            }),
            text: str('Frase lista para mostrar, por ejemplo "Porque te gustó Prisoners"'),
          },
          "Por qué se eligió el principal (DF70)",
        ),
        "x-nullable": true,
        description:
          "Por qué se eligió el principal, con el título de tus gustos al que más se parece; null sin sesión, sin historial o si no se parece a nada",
      },
    }),
  }),

  SwipeDeck: object({
    data: { type: "array", items: ref("HomeCard") },
    meta: object({
      rangeDays: {
        type: "integer",
        "x-nullable": true,
        description: "Ya no se usa (DF70, antes el rango de estreno más amplio): siempre null",
      },
      personalized: {
        type: "boolean",
        description:
          "true si el mazo se armó con tu historial; false si no había nada parecido a lo que te gusta y salieron los mejor puntuados",
      },
    }),
  }),

  HomeSection: object({ data: { type: "array", items: ref("Title") } }),

  HomeRecommended: object({
    data: { type: "array", items: ref("Title") },
    basedOn: object(
      {
        titles: {
          type: "array",
          items: str(),
          description:
            "Hasta 5 títulos de tus gustos (calificados alto, Me gusta, Quiero ver o en tus listas)",
        },
        genres: { type: "array", items: str(), description: "Hasta 3 géneros, por peso" },
      },
      "Vacío si todavía no calificaste alto, ni marcaste Me gusta, ni guardaste nada que sirva de base",
    ),
  }),

  HomeTrending: object({
    data: { type: "array", items: ref("Title") },
    meta: object({
      days: { type: "integer", description: "Período considerado" },
      fromRatings: {
        type: "integer",
        description: "Cuántos salen de las calificaciones del período (los primeros)",
      },
      filled: {
        type: "integer",
        description: "Cuántos son relleno con los mejor puntuados (los últimos)",
      },
    }),
  }),

  Rating: object({
    _id: objectId(),
    userId: str("Id del autor (Better Auth)"),
    titleId: objectId("Id del título calificado"),
    ...fromBody(zodToSwagger(upsertRatingSchema)),
    author: ref("PublicUser"),
    title: {
      ...object({
        _id: objectId(),
        title: str(),
        posterUrl: nullableStr(),
        type: str(undefined, { enum: [...TITLE_TYPES] }),
      }),
      "x-nullable": true,
      description: "null si el título se borró",
    },
    ...softDelete,
  }),

  RatingSummary: object(
    {
      titleId: objectId(),
      season: { type: "integer", "x-nullable": true, description: "null = el título completo" },
      average: {
        type: "number",
        "x-nullable": true,
        description: "Promedio de 0,5 a 5 con 2 decimales; null si nadie puntuó",
      },
      ratingsCount: int("Calificaciones con puntaje"),
      watchedCount: int('"La vi"'),
      likedCount: int('"Me gusta"'),
      reviewsCount: int("Con reseña"),
      distribution: {
        type: "object",
        description: 'Cantidad por puntaje: siempre las 10 claves de "0.5" a "5"',
        additionalProperties: { type: "integer" },
        example: {
          "0.5": 0,
          "1": 0,
          "1.5": 0,
          "2": 1,
          "2.5": 0,
          "3": 2,
          "3.5": 1,
          "4": 4,
          "4.5": 2,
          "5": 3,
        },
      },
      mia: {
        ...ref("Rating"),
        description: "La calificación propia (con sesión); null si no hay o sin sesión",
      },
    },
    "Resumen de la comunidad de un título o una temporada (solo calificaciones activas)",
  ),

  AgentTitle: object({
    id: objectId("Id del título (para ir a /titulos/:id)"),
    title: str(),
    year: {
      type: "integer",
      "x-nullable": true,
      description: "Año de estreno; null si no se sabe",
    },
    type: str(undefined, { enum: [...TITLE_TYPES] }),
    posterUrl: nullableStr(),
  }),

  AgentReply: object(
    {
      reply: str("Respuesta en texto, hasta 2000 caracteres"),
      titles: {
        type: "array",
        items: ref("AgentTitle"),
        description:
          "Los títulos que nombra la respuesta, en orden. Solo salen títulos que devolvieron las herramientas",
      },
    },
    "Respuesta del asistente (F8, DF43)",
  ),

  ProfileSummary: object(
    {
      memberSince: dateTime('Cuándo se creó la cuenta ("Miembro desde")'),
      counts: object(
        {
          watched: int(
            "Títulos vistos (distintos: una serie con varias temporadas vistas cuenta una vez)",
          ),
          watchlist: int('Títulos en "Para ver"'),
          liked: int('Títulos con "Me gusta"'),
          reviews: int(
            "Reseñas públicas (una por título o temporada con texto, sin las ocultas por moderación)",
          ),
          lists: int("Listas propias, públicas y privadas"),
        },
        "Solo de títulos activos; coinciden con las pestañas del perfil",
      ),
      level: object(
        {
          key: str("Clave del nivel (espectador, espectador-curioso, aficionado, entusiasta, critico, experto, cinefilo, cinefilo-experimentado, cinefilo-veterano o leyenda-del-cineclub)", {
            enum: ["espectador", "espectador-curioso", "aficionado", "entusiasta", "critico", "experto", "cinefilo", "cinefilo-experimentado", "cinefilo-veterano", "leyenda-del-cineclub"],
          }),
          name: str("Nombre para mostrar", { example: "Aficionado" }),
          points: int("Títulos vistos (los puntos del nivel)"),
          from: int("Títulos vistos con los que se llegó al nivel actual"),
          next: {
            ...object({ key: str(), name: str(), at: int("Títulos vistos que piden") }),
            "x-nullable": true,
            description: "El próximo nivel; null en el último",
          },
          percent: int(
            "0 a 100: avance dentro del nivel actual hacia el siguiente (100 en el último)",
          ),
        },
        "Nivel por títulos vistos (DF41, escala de DF77): Espectador 0, Espectador curioso 10, Aficionado 50, Entusiasta 100, Crítico 200, Experto 350, Cinéfilo 550, Cinéfilo experimentado 800, Cinéfilo veterano 1200, Leyenda del cineclub 1800",
      ),
    },
    "Encabezado del perfil: miembro desde, contadores y nivel (F7, DF41)",
  ),

  ListSummary: object(
    {
      _id: objectId(),
      ownerId: str("Id del dueño (Better Auth)"),
      ...fromBody(zodToSwagger(createListSchema), ["items"]),
      owner: ref("PublicUser"),
      itemsCount: int("Títulos activos de la lista"),
      posters: {
        type: "array",
        items: { type: "string" },
        description: "Hasta 4 pósters para la portada",
      },
      contains: bool("Solo en /mias?contiene=: si la lista ya tiene ese título"),
      ...softDelete,
    },
    "Una lista en los listados (sin sus títulos)",
  ),

  PrivateListStub: object(
    {
      _id: objectId(),
      name: str(),
      owner: ref("PublicUser"),
      isPublic: { type: "boolean", example: false },
      itemsCount: int(),
      active: bool(),
    },
    "Lista PRIVADA de otro usuario en la moderación de un admin (DF35): solo lo mínimo",
  ),

  ListItem: object({
    titleId: objectId(),
    note: nullableStr("Comentario del dueño sobre ese título"),
    addedAt: dateTime(),
    title: object({
      _id: objectId(),
      title: str(),
      posterUrl: nullableStr(),
      type: str(undefined, { enum: [...TITLE_TYPES] }),
      releaseDate: dateTime(undefined, true),
    }),
  }),

  ListDetail: object(
    {
      _id: objectId(),
      ownerId: str(),
      ...fromBody(zodToSwagger(createListSchema), ["items"]),
      owner: ref("PublicUser"),
      itemsCount: int(),
      items: {
        type: "array",
        items: ref("ListItem"),
        description: "En orden; sin los títulos dados de baja",
      },
      ...softDelete,
    },
    "Detalle de una lista (también la respuesta de cada escritura)",
  ),

  TmdbSearchResult: object({
    type: str(undefined, { enum: [...TITLE_TYPES] }),
    tmdbId: int(),
    title: str(),
    originalTitle: nullableStr(),
    overview: nullableStr(),
    releaseDate: nullableStr("AAAA-MM-DD"),
    posterUrl: nullableStr(),
    tmdbRating: { type: "number", "x-nullable": true },
    localId: nullableStr("_id local si ya está en el catálogo y activo; si no, null"),
  }),

  ImportSummary: object({
    requested: object({ movies: int(), series: int() }),
    found: object({ movies: int(), series: int() }),
    created: int(),
    updated: int(),
    skipped: int("Ya estaban como alta manual con ese tmdbId"),
    failed: int(),
    seconds: { type: "number" },
  }),

  Session: object(
    {
      id: str("Id de la sesión (no es el token: el token nunca sale de /api/sesiones)"),
      current: bool("true = la sesión con la que se hizo este pedido"),
      browser: nullableStr("Ej.: Chrome, Firefox, Safari, Edge; null si no se reconoce"),
      os: nullableStr("Ej.: Windows, Android, iOS, macOS; null si no se reconoce"),
      deviceType: { type: "string", enum: ["desktop", "mobile", "tablet"], "x-nullable": true },
      userAgent: nullableStr("User-Agent crudo"),
      ipAddress: nullableStr(
        "Puede ser null (detrás de los proxies de Render no siempre se conoce)",
      ),
      createdAt: dateTime("Inicio de la sesión"),
      updatedAt: dateTime(
        "Última actividad registrada (Better Auth renueva la sesión como mucho una vez por día)",
      ),
      expiresAt: dateTime(),
    },
    "Una sesión activa (no vencida): las propias en /api/sesiones; las de otro usuario en /api/sesiones/usuario/:userId",
  ),

  // ---- Better Auth ----
  AuthError: object(
    {
      code: str("Código del error, ej.: UNAUTHORIZED"),
      message: str("Mensaje (en inglés, salvo los del hook user-management-guard)"),
    },
    "Formato de error de Better Auth (/api/auth/*): distinto del de nuestra API",
  ),

  User: object({
    id: str(),
    email: str(undefined, { format: "email" }),
    emailVerified: bool(),
    name: str("Nombre completo"),
    username: nullableStr(
      "Único, en minúsculas; null en cuentas sociales hasta completar el perfil",
    ),
    firstName: nullableStr(),
    lastName: nullableStr(),
    image: nullableStr(),
    role: str(undefined, { enum: ["user", "admin", "superadmin"] }),
    banned: {
      type: "boolean",
      "x-nullable": true,
      description: "true = dado de baja (no puede iniciar sesión)",
    },
    banReason: nullableStr(),
    banExpires: dateTime(undefined, true),
    createdAt: dateTime(),
    updatedAt: dateTime(),
  }),

  AuthSession: object(
    {
      id: str(),
      token: str("Token de la sesión (va firmado en la cookie)"),
      userId: str(),
      expiresAt: dateTime(),
      ipAddress: nullableStr(),
      userAgent: nullableStr(),
      impersonatedBy: nullableStr(),
      createdAt: dateTime(),
      updatedAt: dateTime(),
    },
    "Sesión tal como la guarda Better Auth",
  ),

  // ---- Comunidad (DF72) ----

  CommunityLevel: object({
    key: str("Clave del nivel", {
      enum: ["espectador", "espectador-curioso", "aficionado", "entusiasta", "critico", "experto", "cinefilo", "cinefilo-experimentado", "cinefilo-veterano", "leyenda-del-cineclub"],
    }),
    name: str("Nombre para mostrar (por ejemplo Aficionado o Cinéfilo experimentado)"),
  }),

  CommunityTitle: object({
    id: objectId("Id del título"),
    title: str(),
    posterUrl: nullableStr(),
    year: { type: "integer", "x-nullable": true },
    type: str(undefined, { enum: [...TITLE_TYPES] }),
  }),

  CommunityUser: object(
    {
      id: str("Id del usuario"),
      name: nullableStr(),
      username: nullableStr("Sin @; null si es una cuenta social sin username"),
      image: nullableStr("URL de la foto, si tiene"),
      level: ref("CommunityLevel"),
    },
    "Usuario público con su nivel (DF41, por títulos vistos). Nunca el email, el rol ni las sesiones",
  ),

  CommunityReview: object(
    {
      id: objectId("Id de la calificación"),
      score: { type: "number", "x-nullable": true, description: "0,5 a 5; null si no puntuó" },
      text: str("La reseña; si es larga, se recorta a 280 caracteres y termina en …"),
      truncated: bool("true = el texto se recortó"),
      hasSpoilers: bool("El autor marcó que tiene spoilers (el front lo tapa)"),
      season: {
        type: "integer",
        "x-nullable": true,
        description: "null = el título completo; un número = esa temporada",
      },
      createdAt: dateTime(),
      title: ref("CommunityTitle"),
      author: ref("CommunityUser"),
    },
    "Una reseña con su título y su autor",
  ),

  CommunityReviewsPage: object({
    data: { type: "array", items: ref("CommunityReview") },
    meta: ref("PaginationMeta"),
  }),

  CommunityList: object(
    {
      id: objectId("Id de la lista"),
      name: str(),
      description: nullableStr(),
      updatedAt: dateTime(),
      itemsCount: int("Títulos visibles (los dados de baja no cuentan)"),
      posters: { type: "array", items: { type: "string" }, description: "Hasta 4 pósters" },
      owner: ref("PublicUser"),
    },
    "Una lista pública destacada",
  ),

  CommunityListsPage: object({
    data: { type: "array", items: ref("CommunityList") },
    meta: ref("PaginationMeta"),
  }),

  CommunityCounts: object({
    watched: int("Títulos vistos"),
    reviews: int("Reseñas públicas"),
    lists: int("Listas públicas"),
  }),

  CommunityCritic: object(
    {
      id: str(),
      name: nullableStr(),
      username: nullableStr(),
      image: nullableStr(),
      level: ref("CommunityLevel"),
      counts: ref("CommunityCounts"),
    },
    "Un usuario del ranking de críticos",
  ),

  CommunityCritics: object({ data: { type: "array", items: ref("CommunityCritic") } }),

  CommunityProfile: object(
    {
      id: str(),
      name: nullableStr(),
      username: nullableStr(),
      image: nullableStr(),
      level: ref("CommunityLevel"),
      memberSince: dateTime("Fecha de alta", true),
      counts: ref("CommunityCounts"),
      reviews: {
        type: "array",
        description: "Sus últimas 10 reseñas (sin `author`: es este mismo usuario)",
        items: object({
          id: objectId(),
          score: { type: "number", "x-nullable": true },
          text: str(),
          truncated: bool(),
          hasSpoilers: bool(),
          season: { type: "integer", "x-nullable": true },
          createdAt: dateTime(),
          title: ref("CommunityTitle"),
        }),
      },
      lists: {
        type: "array",
        description: "Sus listas públicas, hasta 12 (sin `owner`: es este mismo usuario)",
        items: object({
          id: objectId(),
          name: str(),
          description: nullableStr(),
          updatedAt: dateTime(),
          itemsCount: int(),
          posters: { type: "array", items: { type: "string" } },
        }),
      },
    },
    "Perfil público: nunca el email, el rol, las sesiones ni las listas privadas",
  ),

  CommunityProfileResponse: object({ data: ref("CommunityProfile") }),

  CommunityHome: object({
    data: object({
      reviews: { type: "array", items: ref("CommunityReview"), description: "Las 6 más recientes" },
      lists: { type: "array", items: ref("CommunityList"), description: "Las 4 destacadas" },
      critics: { type: "array", items: ref("CommunityCritic"), description: "Los 5 primeros" },
    }),
  }),
};
