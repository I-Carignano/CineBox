# SPEC — CineBox (TP Final)

> **Estado al cierre del TP2.** Evoluciona según [`docs/PLAN_FINAL.md`](PLAN_FINAL.md); cada fase actualiza las secciones que toca.

Especificación técnica del sistema. Si algo de acá contradice a [`CONSIGNA_FINAL.md`](CONSIGNA_FINAL.md), **gana la consigna**: avisar y corregir este archivo. La consigna y el plan del TP2 quedaron como historia en [`docs/tp2/`](tp2/).

## 1. Qué es la app

Catálogo de películas full stack.

- **Cualquiera (sin sesión):** ve el listado con búsqueda, filtros y paginación, y el detalle de cada película.
- **`user` (rol por defecto al registrarse):** lo mismo, más su perfil. **No escribe en el catálogo** (DF08, F1): cualquier POST/PUT/PATCH/DELETE de películas le da **403**, y el front no le muestra ningún botón de crear, editar o borrar (las acciones solo existen en `/admin`).
- **`admin`:** crea, edita y borra **todas** las películas desde `/admin`, con **baja lógica** (restaurable) y **baja física** (F1, DF27). En `/admin/usuarios` (F8d) **no ve a los superadmin**, ve a los admin sin acciones, y sobre los usuarios con rol `user` puede dar de baja, reactivar, eliminar y **ascender a `admin`** (F12: es el único cambio de rol que puede hacer, y después no puede tocar a ese admin).
- **`superadmin` (F8c):** todo lo del admin, más **gestionar usuarios** en `/admin/usuarios`: ve a todos y, sobre cualquiera menos sí mismo (admins incluidos), cambia el rol (`user` / `admin` / `superadmin`), da de baja (ban), reactiva (unban) y elimina. Un usuario eliminado deja sus películas en el catálogo (su autor se muestra como "—"). Nadie puede cambiarse su propio rol. Se crea con el seed (`SEED_SUPERADMIN_*`) o lo asigna otro superadmin.
- **Perfil (F8d, F8e):** cualquier usuario logueado edita su nombre de usuario, nombre y apellido en `/perfil` (con el lápiz, en un modal) y puede vincular cuentas de GitHub/Google. Quien entró con GitHub/Google puede **agregar email y contraseña** para entrar también así. El email no se edita.
- **Calificaciones (F4, DF09):** cualquier usuario logueado marca "La vi", "Me gusta", "Para ver", puntúa (0,5 a 5) y reseña títulos (o una temporada de una serie); edita y borra **solo las suyas** (403 sobre ajenas). El admin y el superadmin moderan todas: ocultar (baja lógica), restaurar y borrar (baja física). Ver §3d.
- **Perfil completo obligatorio (F8e):** con sesión y sin nombre de usuario (cuentas sociales), todas las rutas redirigen a `/completar-perfil`.

> **Desvío aprobado de la consigna.** La consigna dice "user: solo puede leer" y "escritura con `requireRole("admin")`". El profe aprobó (respuesta a P03: "Sí") este esquema, en el que el `user` también escribe sobre lo suyo. Conviene guardar esa respuesta (captura o mail) por si hace falta mostrarla; el README (F11) lo aclara.

> **Reemplazado en el TP Final (backend en F1, PR `fix/f1-permisos-backend`).** Este desvío del TP2 (el `user` crea películas) queda reemplazado por **DF08/DF09**: los **Títulos son solo del admin** (el `user` recibe 403 al escribir) y el `user` escribe **solo sus propias calificaciones y listas** (F4/F5). Las películas que cargaron users en el TP2 quedan en el catálogo con su `createdBy` histórico (DF26). Ver `docs/DECISIONES.md`, `docs/PLAN_FINAL.md` §1–2 y los acuerdos con el docente en `docs/CONSIGNA_FINAL.md`.

## 2. Stack y versiones

Las mismas del repo de la materia a noviembre de 2026. No cambiar versiones mayores sin avisar.

| Capa | Tecnología |
|---|---|
| Runtime | Node 22 (local y Render) |
| Backend | Express 5 + TypeScript (ESM, `module: nodenext`), Mongoose 9, Zod 4, dotenv, swagger-ui-express 5 (F6), @aws-sdk/client-s3 3, multer 2 y sharp 0.35 (F7: imágenes en Cloudflare R2; sharp recorta el póster y el backdrop de los títulos, DF39) |
| Auth | better-auth 1.7 + @better-auth/mongo-adapter 1.7 + mongodb 7.5, plugin `admin()` |
| Frontend | React 19 + Vite 8 + TypeScript, React Router 7, React Hook Form 7 + @hookform/resolvers + Zod 4, Redux Toolkit 2 (RTK Query), axios, Tailwind CSS 4 |
| Base | MongoDB Atlas (una base para dev y otra para prod en el mismo cluster) |
| Deploy | Render: backend como Web Service, frontend como Static Site |

**No se usan:** `cors`, `cookie-parser`, `jsonwebtoken`, `bcrypt` (auth hecha a mano), ni nada de LangChain/agente de las clases 14–15.

## 3. Entidad `Movie`, expuesta como recurso `/api/peliculas`

El código va en inglés, como en el repo del profe (`Movie`, `movies.service.ts`). La URL pública está en español y en plural: `/api/peliculas`.

| Campo | Tipo Mongoose | Zod (crear) | Reglas |
|---|---|---|---|
| `title` | String | `z.string().trim().min(1).max(150)` | requerido |
| `director` | String | `z.string().trim().min(1).max(100)` | requerido |
| `genre` | String (enum) | `z.enum(GENRES)` | requerido |
| `durationMinutes` | Number | `z.number().int().min(1).max(600)` | requerido |
| `releaseDate` | Date | `z.iso.date()` (YYYY-MM-DD) | requerido; no puede ser futura a más de 5 años |
| `rating` | Number | `z.number().min(0).max(10).refine(v => Number.isInteger(Math.round(v * 10 * 1e6) / 1e6), { error: "El rating admite un solo decimal" })` | requerido, 1 decimal (no usar `multipleOf` por los flotantes) |
| `available` | Boolean | `z.boolean().optional()` | default `true` **en el modelo de Mongoose**, no en Zod |
| `synopsis` | String | `z.string().trim().max(1000).optional()` | opcional |
| `posterUrl` | String | `z.url().optional()` | opcional |
| `createdBy` | String (id de usuario de Better Auth) | **no viene en el body** | lo pone el server con `req.user.id`; desde F1 es solo el dato de quién la cargó (no da permisos ni filtra) |
| `active` | Boolean (indexado) | **no viene en el body** | default `true`. Baja lógica (F1, DF27): `false` = dada de baja. Solo lo cambian `DELETE /:id` y `PATCH /:id/restaurar`. No confundir con `available` |
| `deletedAt` | Date \| null | **no viene en el body** | default `null`; fecha de la baja lógica (se conserva si se repite el DELETE) |
| `createdAt` / `updatedAt` | Date | — | `timestamps: true` |

**Documentos viejos (sin `active`):** no se migran. Las consultas públicas filtran `{ active: { $ne: false } }`, que los incluye, y Mongoose les completa el default (`active: true`, `deletedAt: null`) al leerlos. No hay índices únicos en `Movie`: una película inactiva no impide crear otra igual. El seed busca por título **incluyendo** las inactivas, así que no vuelve a crear una película del seed dada de baja lógica (se restaura desde el panel).
| `author` | — (no se guarda) | — | **Solo en las respuestas** de GET lista, GET por id y QUERY: `{ id, username, name }` (ver abajo) |

**`author` (F8b).** El service junta los `createdBy` distintos de la página, hace **una** consulta a la colección `user` de Better Auth (proyectando solo `username` y `name`, sin populate ni email) y agrega a cada película `author: { id, username, name }`: `username` es el username real o `null` (los usuarios de GitHub/Google no tienen y no se les inventa uno) y `name` es el nombre o `null` (si el usuario ya no existe, ambos `null`). El front muestra `@username` si existe, si no `name`, si no "—". POST/PUT/PATCH devuelven la película sin `author`.

`GENRES = ["accion", "aventura", "animacion", "ciencia_ficcion", "comedia", "documental", "drama", "fantasia", "romance", "suspenso", "terror"] as const`

Tipos usados: texto, número, fecha, booleano y enum. La consigna pide mínimo 3.

`updateMovieSchema = createMovieSchema.partial().refine(obj => Object.keys(obj).length > 0, { error: "Hay que mandar al menos un campo" })`.

**Sin defaults en Zod:** en Zod 4 un `.default()` se aplica también dentro de `.partial()`, y un PATCH `{ title }` pisaría `available` con `true`. Por eso `createMovieSchema` no lleva ningún `.default()`; el default de `available` vive en el modelo de Mongoose (`default: true`).
Zod es **estricto**: un campo desconocido como `createdBy` en el body se rechaza con 400 (`z.strictObject`).

## 3b. Entidad `Title`, expuesta como recurso `/api/titulos` (F3)

Reemplaza a `Movie`: películas y series. Código en `models/Title.ts`, `schemas/title.schema.ts`, `services/titles.service.ts`, `controllers/titles.controller.ts` y `routes/titles.routes.ts`, con las mismas capas y el mismo estilo que películas.

| Campo | Tipo Mongoose | Zod (crear) | Reglas |
|---|---|---|---|
| `type` | String (enum) | `z.enum(["movie","series"])` | requerido |
| `title` | String | `z.string().trim().min(1).max(200)` | requerido |
| `originalTitle` | String | `max(200).optional()` | opcional |
| `overview` | String | `max(5000).optional()` | opcional (sinopsis) |
| `releaseDate` | Date | `z.iso.date().optional()` | opcional |
| `runtimeMinutes` | Number | `int().min(1).max(1000).optional()` | opcional; series: duración promedio del episodio |
| `genres` | [String] (enum) | `z.array(z.enum(TITLE_GENRES)).max(10)` | default `[]` |
| `directors` | [String] | `max(20)` | default `[]` |
| `cast` | [{ `name`, `character`, `profileUrl` }] | strict, `max(20)`; `profileUrl: z.url().nullable().optional()` | default `[]`; `profileUrl` default `null` |
| `posterUrl` / `backdropUrl` | String | `z.url().optional()` | opcionales. En un título de TMDB es la URL de TMDB; en uno manual puede ser una URL externa o la **URL pública de R2** que dejan `PUT /:id/poster` y `PUT /:id/backdrop` (F7, DF39) |
| `tmdbId` | Number \| null | `int().positive().nullable().optional()` | default `null` (alta manual) |
| `tmdbRating` | Number | `min(0).max(10).optional()` | informativo |
| `seasons` | [{ `number`, `name`, `episodeCount`, `airDate` }] | strict, `max(100)` | default `[]`; **solo series** (400 "Las temporadas son solo para series") |
| `providersAR` | [{ `name`, `logoUrl` }] | strict, `max(30)` | default `[]` |
| `originalLanguage` | String (lowercase) | `regex(/^[a-z]{2,3}$/).optional()` | opcional, ISO 639-1 (ej.: `en`) |
| `originCountries` | [String] | `z.array(z.string().max(100)).max(20).optional()` | default `[]`; nombres en español |
| `networks` | [String] | `z.array(z.string().max(100)).max(20).optional()` | default `[]`; solo series (cadenas) |
| `source` | String (enum) | `z.enum(["tmdb","manual"]).optional()` | default `manual` en el modelo |
| `featured` | Boolean (indexado) | `z.boolean().optional()` | default `false` en el modelo |
| `active` / `deletedAt` | Boolean (indexado) / Date \| null | **no vienen en el body** | baja lógica, igual que `Movie` (DF27) |
| `createdBy` | String \| null (indexado) | **no viene en el body** | `req.user.id` del admin que lo crea |
| `createdAt` / `updatedAt` | Date | — | `timestamps: true` |

`TITLE_GENRES = ["accion", "animacion", "aventura", "belico", "ciencia_ficcion", "comedia", "crimen", "documental", "drama", "familia", "fantasia", "historia", "infantil", "misterio", "musica", "reality", "romance", "suspenso", "terror", "western"]`: incluye los 11 de `GENRES`, así la migración copia el género tal cual.

**Póster y backdrop de los títulos manuales (F7, DF39):** el admin los sube como archivo en vez de pegar una URL. `PUT /api/titulos/:id/poster` y `PUT /api/titulos/:id/backdrop` reciben `multipart/form-data` con el campo **`imagen`** (JPG, PNG o WEBP verificado por los primeros bytes, hasta **5 MB**); el server la re-codifica con **sharp** (orientación EXIF aplicada, recorte `cover` centrado y salida **WEBP**, así que la salida no lleva EXIF): **póster 500 × 750 (2:3)**, **backdrop 1280 × 720 (16:9)**. Se guarda en R2 con la clave `titulos/<id>/poster-<timestamp>.webp` o `titulos/<id>/backdrop-<timestamp>.webp` y en Mongo **solo la URL pública** (`posterUrl` / `backdropUrl`). `DELETE` de los mismos paths deja el campo sin valor. Al reemplazar o quitar, el objeto anterior se borra de R2 **solo si es nuestro** (empieza con `R2_PUBLIC_URL/titulos/<id>/`): una URL de TMDB o de otro sitio no se toca. Un título con **`source: "tmdb"`** responde **409** en los cuatro endpoints (su imagen la maneja TMDB y la resincronización la pisaría). La **baja lógica** no toca las imágenes (restaurar las devuelve); la **baja física** borra en R2 todo `titulos/<id>/` (mejor esfuerzo: si R2 falla se loguea y se sigue).

**No existe `available`:** el "disponible" de `Movie` no se migra ni se expone (todo título es del catálogo para calificar). Mandarlo en el body da 400 "Campo no permitido".

**Índices:** único parcial `{ type: 1, tmdbId: 1 }` con `partialFilterExpression: { tmdbId: { $type: "number" } }` (varios títulos manuales con `tmdbId: null` no chocan) y de texto sobre `title` + `originalTitle` (`default_language: "none"`). El buscador usa regex escapada (para encontrar palabras a medias); el índice de texto queda para el import de TMDB. Un `tmdbId` repetido se responde **400** "Ya existe un título con ese id de TMDB" (el service lo revisa antes de guardar; no se usa 409).

**Schemas:** `createTitleSchema` (POST y PUT, strict, sin `.default()`), `updateTitleSchema` (`.partial()` + al menos un campo; en el PATCH, que las temporadas sean de una serie se revisa en el controller combinando con el `type` guardado), `listTitlesQuerySchema` y `deleteTitleQuerySchema`.

**Migración (`npm run migrate:titulos`, `backend/scripts/migrar-peliculas-a-titulos.ts`):** copia cada `Movie` a `Title` con el **mismo `_id`** (así es idempotente: si el `_id` ya existe se saltea), `type: "movie"`, `source: "manual"`, `tmdbId: null`. Mapeo: `synopsis` → `overview`, `durationMinutes` → `runtimeMinutes`, `genre` → `genres: [genre]`, `director` → `directors: [director]`, `rating` → `tmdbRating`; conserva `posterUrl`, `releaseDate`, `createdBy`, `active`/`deletedAt` y las fechas. `available` no se copia. No borra la colección de películas. Log: `películas encontradas: N · migradas: X · salteadas (ya estaban): Y`.

**`/api/peliculas` queda deprecado:** sigue funcionando igual (§3 y §4) hasta que el front use `/api/titulos` (F3, PR 3); después se saca.

## 3c. Integración con TMDB (F3, DF13–DF15)

Catálogo precargado desde TMDB más búsqueda bajo demanda con caché en nuestra base (DF13). Guardar un título de TMDB es una **operación del sistema** (DF14): no pasa por el CRUD de `/api/titulos`, por eso el `user` sigue recibiendo 403 en `POST /api/titulos`.

- **Cliente** (`services/tmdb.client.ts`, `fetch` nativo, sin dependencias): base `https://api.themoviedb.org/3`, `TMDB_TOKEN` como `Authorization: Bearer` (nunca se loguea ni se devuelve; los errores solo nombran la ruta), `language` = constante `TMDB_LANGUAGE` (**es-MX**: TMDB casi no tiene traducciones es-AR y cae a las de España, como "Resacón en Las Vegas"; es-MX trae los títulos latinos, "¿Qué pasó ayer?") con respaldo `TMDB_FALLBACK_LANGUAGE` (en-US), timeout de 10 s, como mucho **4 requests en paralelo** (cola simple) y hasta 3 reintentos ante 429 respetando `Retry-After`. Errores como `TmdbError(status)`: 404 de TMDB → 404 al cliente; 401 (token inválido), timeout o 5xx → 500 genérico (detalle en `console.error`).
- **Mapper** (`services/tmdb.mapper.ts`, funciones puras). Película: `/movie/{id}?append_to_response=credits,watch/providers`. Serie: `/tv/{id}?append_to_response=aggregate_credits,watch/providers` (las temporadas vienen en el detalle). Mapeo: `title`/`name`, `original_title`/`original_name`, `overview` (si viene vacío en es-MX se pide en **en-US**), `release_date`/`first_air_date`, `runtime` (series: promedio de `episode_run_time`; si viene vacío, el `runtime` de `last_episode_to_air` o, si no hay, de `next_episode_to_air`; sin ninguno, el campo no se guarda), géneros **por id** a `TITLE_GENRES` (ej.: 10759 Action & Adventure → `accion` + `aventura`, 10765 Sci-Fi & Fantasy → `ciencia_ficcion` + `fantasia`; TV Movie, News y Talk se descartan), directores (`crew` con `job: "Director"`; series: `created_by`), elenco top 10 `{ name, character, profileUrl }` (`profileUrl` = `profile_path` en `w185`, `null` si no tiene; películas: `credits.cast` en el orden de TMDB; series: `aggregate_credits.cast`, el de todas las temporadas, ordenado por `total_episode_count` y con `character` = el primero de `roles`), `posterUrl` `w500` y `backdropUrl` `w1280` de `image.tmdb.org/t/p`, `tmdbRating` (`vote_average` con 1 decimal; sin votos, vacío), temporadas sin la 0 ("Especiales"), `originalLanguage` (`original_language`, sin el `xx` de "sin idioma"), `originCountries` (códigos de `origin_country` —en películas, si no viene, los de `production_countries`— pasados a nombres en español con `Intl.DisplayNames("es")`: `US` → "Estados Unidos"), `networks` (series: `networks[].name`; películas: `[]`), `providersAR` desde `watch/providers.results.AR.flatrate` (`logoUrl` en `w92`) y `source: "tmdb"`. Los textos se recortan a los máximos del modelo.
- **Upsert** (`titlesService.saveTmdbTitle`): por `{ type, tmdbId }`. Si existe, se actualizan los datos de TMDB y **no** se tocan `featured`, `active`, `deletedAt` ni `createdBy`. Si no, se crea con `createdBy: null`. Un título con ese `tmdbId` pero `source: "manual"` **no se toca** (se cuenta como salteado). Ante un choque con el índice único (dos pedidos a la vez) se usa el que ya quedó.
- **Import** (`tmdbService.importPopular`): ids de `/movie/popular` y `/tv/popular` (20 por página, hasta la página 500, sin repetidos; si TMDB repite alguno se pide una página más), 8 títulos procesándose a la vez (el cliente igual no pasa de 4 requests). Un título que falla se cuenta y se loguea; no corta el resto. Devuelve `{ requested, found, created, updated, skipped, failed, seconds }`.
- **Vincular manuales** (`npm run link:tmdb [-- --dry-run]`, `backend/scripts/vincular-tmdb.ts`; lógica en `tmdbService.findTmdbMatch` y `linkManualTitle`): para cada título `source: "manual"` con `tmdbId: null` busca en `/search/movie` (series: `/search/tv`) por título (sin el texto entre paréntesis, que igual cuenta para comparar) y año: primero con `year` en es-MX, después en en-US, y si no hay match claro, sin el año en los dos idiomas. **Match claro:** año ±1 y título normalizado (sin tildes, signos ni mayúsculas) igual al título, al original o al de los paréntesis; si no, el primer resultado con año ±1 y **popularidad alta** (≥ 1000 votos). Con match: `tmdbId`, `source: "tmdb"` y los datos del mapper, conservando `_id`, `featured`, `active`, `deletedAt` y `createdBy`. Si otro título ya tiene ese `{ type, tmdbId }`, no toca nada y lo loguea como **conflicto**. `--dry-run` no pide el detalle ni guarda. Idempotente: los vinculados dejan de ser manuales sin `tmdbId`. En `peliculas-dev`: 31 vinculados, 0 sin match (3 en una segunda pasada, después de borrar los duplicados que el import había traído antes de vincular).
- **Script** `npm run import:tmdb -- --movies=N --series=N` (`backend/scripts/importar-tmdb.ts`; por defecto 2000 y 500, máximo 10.000 por tipo), con progreso cada 25 títulos. Medido contra `peliculas-dev`: 40 películas + 20 series en unos 4 s (6 s con la conexión); la segunda corrida actualiza sin duplicar.
- **Resincronizar** (`npm run resync:tmdb [-- --limit=N] [-- --type=movie|series]`, `backend/scripts/resincronizar-tmdb.ts`): lee `{ type, tmdbId }` de todos los títulos con `source: "tmdb"` (también los dados de baja), ordenados por `_id`, y llama a `syncTitle` para cada uno (el mismo upsert del import: relee el documento justo antes de guardar y no toca `featured`, `active`, `deletedAt` ni `createdBy`). De a 4 títulos (`runPool`, exportado de `tmdb.service`), progreso cada 25 y resumen `actualizados · no están más en TMDB · salteados · fallidos` con segundos y segundos por título. Un 404 de TMDB se cuenta aparte y el título queda como estaba (no se borra nada). Medido contra `peliculas-dev`: 20 películas en 2,2 s (0,11 s por título) y 5 series en 1,1 s → los ~2.500 de producción, unos 5 minutos.
- **PUT de `/api/titulos`:** es reemplazo completo, así que `originalLanguage`, `originCountries`, `networks` y `cast[].profileUrl` que no vengan en el body se borran. El `toTitlePayload` del front los reenvía tal cual (§6), igual que el elenco, las temporadas y las plataformas.
- **Atribución (DF15):** "This product uses the TMDB API but is not endorsed or certified by TMDB" con link a themoviedb.org en el README (§11) y, en el PR del front, en el footer.

## 3d. Entidad `Rating`, expuesta como recurso `/api/calificaciones` (F4)

Lo que cada usuario hace con un título (PLAN §1.2, DF07, DF09, DF10). Código en `models/Rating.ts`, `schemas/rating.schema.ts`, `services/ratings.service.ts`, `controllers/ratings.controller.ts` y `routes/ratings.routes.ts`, mismas capas que títulos.

| Campo | Tipo Mongoose | Zod (body) | Reglas |
|---|---|---|---|
| `userId` | String (indexado) | **no viene en el body** | `req.user.id` de quien califica |
| `titleId` | ObjectId → `Title` (indexado) | **va en la URL** (`/titulo/:titleId`) | requerido; el título tiene que existir y estar activo (si no, 404) |
| `season` | Number \| null | `int().min(0).nullable().optional()` (solo en el PUT) | default `null` = la película o serie completa; un número = esa temporada: **solo series** y la temporada tiene que existir en `seasons` (400). No se cambia con PATCH |
| `score` | Number (`min 0.5`, `max 5`, validador de múltiplo de 0,5) | `min(0.5).max(5)` + pasos de 0,5, `.nullable().optional()` | opcional; `null` = sacar el puntaje. 3.3 → 400 "El puntaje va en pasos de 0,5" |
| `watched` / `liked` / `watchlist` | Boolean | `z.boolean().optional()` | default `false` en el modelo. **Puntuar implica "La vi"**: si viene `score` y no viene `watched`, `watched` pasa a `true` |
| `review` | String (`maxlength 2000`) | `trim().max(2000).nullable().optional()` | opcional; `""` o `null` = sacar la reseña |
| `hasSpoilers` | Boolean | `z.boolean().optional()` | default `false` |
| `watchedAt` | Date \| null | `z.iso.date()` no futura, `.nullable().optional()` | hoy por defecto al marcar "La vi"; se borra si deja de estar vista. Mandarla con `watched: false` → 400 |
| `active` / `deletedAt` | Boolean (indexado) / Date \| null | **no vienen en el body** | baja lógica = **moderación del admin** (ocultar) |
| `createdAt` / `updatedAt` | Date | — | `timestamps: true` |

**Índices:** único `{ userId: 1, titleId: 1, season: 1 }` (una calificación por usuario, título y temporada; `null` cuenta como un valor) y `{ titleId: 1, season: 1, createdAt: -1 }` para las reseñas de un título y el resumen.

**Schemas:** `upsertRatingSchema` (PUT, strict, al menos un dato además de `season`), `updateRatingSchema` (PATCH, strict, sin `season`, al menos un campo), `listRatingsQuerySchema` (`page`, `limit` ≤ 50, `titleId`, `userId`, `season`, `estado`), `myRatingsQuerySchema` (`page`, `limit`, `titleId`, `watched`, `liked`, `watchlist`), `summaryQuerySchema` (`season`) y `deleteRatingQuerySchema` (`permanente`). Un campo de más (ej.: `userId`, `active`) da 400 "Campo no permitido".

**Permisos (DF09, en el controller):**
- **Leer:** público. Una calificación oculta, o de un título dado de baja, es **404** salvo para su dueño y para admin/superadmin.
- **Escribir:** con sesión (401 sin ella). La propia: cualquier rol. Una ajena: **403** para `user`; admin y superadmin pueden editarla.
- **Borrar:** el **dueño** la borra para siempre (204), sea o no admin. El **admin sobre una ajena**: `DELETE` = baja lógica (ocultar, 200), `DELETE ?permanente=true` = baja física (204), `PATCH /:id/restaurar` = volver a mostrarla. Editar una calificación oculta no la vuelve a mostrar.

**Respuesta:** cada calificación sale con `author` (`{ id, name, username, image }`, nunca email ni rol; vacío si el usuario se eliminó) y `title` (`{ _id, title, posterUrl, type }`), armados con una consulta a la colección `user` y una a `titles` por página. Los listados usan una aggregation (`$lookup` al título para descartar los dados de baja + `$facet` para la página y el total).

**Resumen de la comunidad** (`GET /titulo/:titleId/resumen?season=`): aggregation sobre las calificaciones **activas** de ese título y temporada: `average` (promedio de puntajes, 2 decimales, `null` si nadie puntuó), `ratingsCount` (con puntaje), `watchedCount`, `likedCount`, `reviewsCount` y `distribution` (las 10 claves de `"0.5"` a `"5"`, con 0 si no hay). Con sesión, `mia` es la calificación propia (o `null`); sin sesión, `mia: null`.

**Baja de un título:** la **lógica** no toca sus calificaciones (dejan de verse en lo público y vuelven si se restaura). La **física** borra el título y después sus calificaciones (`deleteRatingsOfTitle`): sin el título no se pueden mostrar ni editar. Si el segundo paso fallara, las huérfanas ya quedan fuera de los listados (el `$lookup` exige que el título exista).

## 3e. Entidad `List`, expuesta como recurso `/api/listas` (F5)

Listas de títulos que arma cada usuario (PLAN §1.3, DF09, DF10). Código en `models/List.ts`, `schemas/list.schema.ts`, `services/lists.service.ts`, `controllers/lists.controller.ts` y `routes/lists.routes.ts`, mismas capas que calificaciones.

| Campo | Tipo Mongoose | Zod (body) | Reglas |
|---|---|---|---|
| `ownerId` | String (indexado) | **no viene en el body** | `req.user.id` de quien la crea |
| `name` | String (`trim`, 1–80) | `trim().min(1).max(80)` | requerido al crear; opcional en el PATCH |
| `description` | String (`maxlength 500`) | `trim().max(500).nullable().optional()` | opcional; `""` o `null` = sin descripción |
| `isPublic` | Boolean | `z.boolean().optional()` | default `true` en el modelo |
| `items` | [{ `titleId` (ObjectId → `Title`), `note` (String, `maxlength 280`), `addedAt` (Date, default ahora) }], sin `_id` | solo en el POST: `[{ titleId, note? }]` strict, `max(500)`, sin `titleId` repetidos | el orden del array es el orden de la lista; un título no se repite (Zod, validador del modelo y filtro atómico al agregar); tope 500 (validador del modelo). Después de crearla, los títulos se manejan con `/items` |
| `active` / `deletedAt` | Boolean (indexado) / Date \| null | **no vienen en el body** | baja lógica = **moderación del admin** (ocultar) |
| `createdAt` / `updatedAt` | Date | — | `timestamps: true` |

**Índices:** `{ ownerId: 1 }`, `{ active: 1 }`, `{ isPublic: 1, active: 1, updatedAt: -1 }` (listas públicas recientes) y `{ "items.titleId": 1 }` (las que contienen un título: `?contiene=` y la baja física de un título).

**Schemas:** `createListSchema` (POST, strict), `updateListSchema` (PATCH, strict: `name`, `description`, `isPublic`, al menos uno), `addItemSchema` (`{ titleId, note? }`, strict), `reorderItemsSchema` (`{ titleIds }`, strict, sin repetidos), `listListsQuerySchema` (`page`, `limit` ≤ 50, `ownerId`, `search`, `estado`), `myListsQuerySchema` (`page`, `limit` ≤ 100, default 50, `contiene`) y `deleteListQuerySchema` (`permanente`). Un campo de más (ej.: `ownerId`, `active`) da 400 "Campo no permitido".

**Permisos (DF09, DF35, en el controller):**
- **Ver:** una lista **pública y activa**, cualquiera (también sin sesión). Una **pública oculta** por moderación, el dueño y admin/superadmin. Una **privada**, **solo su dueño** (DF35: lo privado es del usuario); para cualquier otro, admin y superadmin incluidos, es **404** (no 403).
- **Editar** (PATCH, agregar y quitar títulos, orden): con sesión (401 sin ella) y **solo el dueño**. Sobre una ajena que se puede ver: **403 para cualquier rol, admin y superadmin incluidos** (el admin no arma listas ajenas: solo las modera). Sobre una que no se puede ver (privada ajena, u oculta para un `user`): **404**, también para el admin.
- **Borrar y moderar (DF35):** el **dueño** la borra para siempre (204), sea o no admin. Sobre una **pública ajena**, admin y superadmin: `DELETE` = baja lógica (ocultar, 200, idempotente) y `PATCH /:id/restaurar` = volver a mostrarla; `DELETE ?permanente=true` = baja física (204), también admin y superadmin (como en títulos y reseñas). Sobre una **privada ajena**, ninguna moderación: `DELETE`, `?permanente=true` y `/restaurar` dan **403** para admin y superadmin (saben que existe por la moderación, así que no es 404). Un `user` sobre una ajena: 403 si la puede ver, 404 si no. El dueño sigue viendo su lista oculta (con `active: false`) en `/mias` y en el detalle.
- **Oculta que pasa a privada:** el PATCH del dueño no toca `active`, así que **sigue oculta**; mientras sea privada nadie la restaura (403). Si el dueño la vuelve pública, sigue oculta hasta que un admin la restaure.

**Títulos de la lista:**
- **Agregar** (`POST /:id/items`): el título tiene que existir y estar activo (404, también para el admin); va al final con `addedAt` = ahora. Es atómico (`findOneAndUpdate` con `"items.titleId": { $ne: titleId }` + `$push`): si ya estaba, **400** "El título ya está en la lista" (dos pedidos a la vez no lo duplican). Lista con 500 títulos: 400.
- **Quitar** (`DELETE /:id/items/:titleId`): 200 con la lista; 404 si no estaba.
- **Reordenar** (`PUT /:id/items/orden`): `titleIds` tiene que traer **exactamente** los títulos que se ven (los activos), cada uno una vez; si no, 400. Los de títulos dados de baja (que no se ven) se conservan al final, en su orden.
- Un título **dado de baja** (lógica) no se muestra en ninguna lista, no cuenta en `itemsCount` ni da portada, pero no se saca: si se restaura, vuelve a aparecer. La **baja física** de un título lo saca de todas las listas (`removeTitleFromLists`: `updateMany` con `$pull`, sin tocar el `updatedAt` de las listas).

**Respuestas:**
- **`GET /` (DF34):** sin `estado` es la vista pública: **solo públicas y activas, para cualquier rol** (también admin y superadmin; así `/listas` muestra lo mismo a todos). Con `?estado=activas|inactivas|todas` y rol admin o superadmin es la moderación (`/admin/listas`): todas las del estado pedido, **privadas incluidas**; las **privadas ajenas, solo con lo mínimo** (DF35): `{ _id, name, owner, isPublic, itemsCount, active }`, sin `ownerId`, descripción, pósters ni fechas. Las propias del admin y las públicas, completas. Un no admin que manda `estado` lo tiene ignorado: recibe solo públicas y activas (sin error).
- **Listados** (`GET /` y `/mias`, `{ data, meta }`, de la última modificada a la más vieja, desempate por `_id`): cada lista **sin** `items`, con `owner` (`{ id, name, username, image }`, nunca email ni rol; vacío si el usuario se eliminó), `itemsCount` y `posters` (los primeros 4 `posterUrl` de títulos activos, en el orden de la lista). En `/mias?contiene=<titleId>`, además `contains: boolean`. Una consulta a `user` y una a `titles` por página (`lib/public-users.ts`, compartido con calificaciones).
- **Detalle** (`GET /:id` y la respuesta de POST, PATCH, items, orden, ocultar y restaurar): la lista con `owner`, `itemsCount` e `items: [{ titleId, note, addedAt, title: { _id, title, posterUrl, type, releaseDate } }]`, sin los títulos dados de baja.

**Moderación** (sobre listas ajenas, DF35): solo las **públicas**. Admin y superadmin las ven aunque estén ocultas, las ocultan (`DELETE`, baja lógica), las restauran (`/restaurar`) y las borran (`?permanente=true`, baja física). De las privadas ajenas solo ven nombre, dueño, cantidad y estado en el listado de moderación, y no las moderan. Nadie edita listas ajenas.

## 4. API

Base: `/api`. Las rutas de la entidad cuelgan de `/api/peliculas` (como pide la consigna, **sin `/v1`**). Better Auth ocupa `/api/auth/*`.

**Documentación Swagger 2.0 (F6, DF18):** `GET /api/docs` (Swagger UI, `swagger-ui-express`; `/api/docs` redirige a `/api/docs/`) y `GET /api/docs/swagger.json` (la especificación). Públicas. Código en `backend/src/docs/`: `swagger.ts` (paths), `definitions.ts` (modelos de respuesta) y `zod-to-swagger.ts` (body y query params desde los schemas de Zod con `z.toJSONSchema(..., { target: "draft-4", io: "input" })`, pasando "X o null" a `x-nullable`). Sin `host` ni `schemes`: usa el origen desde el que se abre. `basePath: "/"` y paths completos (`/api/...`, más `/health`). Sesión: `securityDefinitions.cookieAuth` (`apiKey`, header `Cookie`); por operación, `security: []` (pública), `[{ cookieAuth: [] }, {}]` (opcional) o `[{ cookieAuth: [] }]` (requerida). Cada respuesta de error lleva su ejemplo (`examples["application/json"]`) con el mensaje real de ese código (401 "Sesión requerida", 403 y 404 del recurso; los de Better Auth con su `{ code, message }` real); la definición `Error` no tiene ejemplo propio. Para probar con sesión se abre desde la URL del **front** (local `http://localhost:5173/api/docs`, prod `https://tp2-peliculas.onrender.com/api/docs`): ahí la cookie es del mismo origen y Better Auth acepta el `Origin` del login. `validatorUrl: null` (sin el badge de validator.swagger.io). El método `QUERY` de películas no existe en Swagger 2.0: se menciona en el GET.

### 4.1 Endpoints

| Método | Ruta | Rol requerido | Éxito | Errores |
|---|---|---|---|---|
| GET | `/api/peliculas` | Público (solo activas; el admin puede pedir `estado`) | 200 `{ data, meta }` | 400 query inválida |
| QUERY | `/api/peliculas` | Público (igual que el GET) | 200 `{ data, meta }` | Igual que el GET, pero con los filtros en el **body** JSON (lineamiento del repo del profe) |
| GET | `/api/peliculas/:id` | Público (el admin ve también las inactivas) | 200 película | 400 id mal formado, 404 no existe **o está inactiva** (salvo para admin) |
| POST | `/api/peliculas` | admin o superadmin | 201 película creada (`createdBy` = el admin) | 400 Zod, 401, 403 (`user`) |
| PATCH | `/api/peliculas/:id` | admin o superadmin | 200 película actualizada | 400, 401, 403 (`user`), 404 |
| PUT | `/api/peliculas/:id` | admin o superadmin | 200 | igual que PATCH, pero exige el objeto completo (`createMovieSchema`) |
| DELETE | `/api/peliculas/:id` | admin o superadmin | **Baja lógica:** 200 con la película (`active: false`, `deletedAt`). Idempotente: si ya estaba inactiva, 200 sin cambios | 400 id mal formado, 401, 403 (`user`), 404 |
| DELETE | `/api/peliculas/:id?permanente=true` | admin o superadmin | **Baja física:** 204 sin body (activa o inactiva) | 400 (id o `permanente` distinto de `true`/`false`), 401, 403, 404 |
| PATCH | `/api/peliculas/:id/restaurar` | admin o superadmin | 200 con la película (`active: true`, `deletedAt: null`). Idempotente sobre una activa | 400, 401, 403, 404 |
| GET | `/api/titulos` | Público (solo activos; el admin puede pedir `estado`) | 200 `{ data, meta }` | 400 query inválida |
| GET | `/api/titulos/:id` | Público (el admin ve también los inactivos) | 200 título | 400 id mal formado, 404 no existe **o está inactivo** (salvo para admin) |
| POST | `/api/titulos` | admin o superadmin | 201 título creado (`createdBy` = el admin) | 400 Zod o `tmdbId` repetido, 401, 403 (`user`) |
| PUT | `/api/titulos/:id` | admin o superadmin | 200 (reemplazo completo: lo opcional que no venga vuelve a su default; no toca `active`, `deletedAt` ni `createdBy`) | 400, 401, 403, 404 |
| PATCH | `/api/titulos/:id` | admin o superadmin | 200 (parcial; `{ featured }` destaca o quita el destacado) | 400, 401, 403, 404 |
| DELETE | `/api/titulos/:id` | admin o superadmin | **Baja lógica:** 200 con el título (`active: false`, `deletedAt`). Idempotente | 400, 401, 403, 404 |
| DELETE | `/api/titulos/:id?permanente=true` | admin o superadmin | **Baja física:** 204 sin body. Borra también las imágenes del título en R2 (DF39) | 400 (id o `permanente` distinto de `true`/`false`), 401, 403, 404 |
| PATCH | `/api/titulos/:id/restaurar` | admin o superadmin | 200 con el título (`active: true`, `deletedAt: null`). Idempotente | 400, 401, 403, 404 |
| PUT | `/api/titulos/:id/poster` | admin o superadmin | 200 con el título y la URL nueva en `posterUrl`. `multipart/form-data`, campo `imagen`: JPG, PNG o WEBP (por bytes), máx. 5 MB. sharp la recorta a 500 × 750 (2:3) en WEBP; R2 `titulos/<id>/poster-<timestamp>.webp`; borra la anterior si era nuestra (DF39) | 400 "Falta la imagen…", "La imagen tiene que ser JPG, PNG o WEBP", "La imagen no puede pesar más de 5 MB", 'La imagen va en el campo "imagen"', "No se pudo leer la imagen…" o id mal formado; 401; 403 (`user`); 404; **409** título de TMDB; 503 R2 sin configurar |
| PUT | `/api/titulos/:id/backdrop` | admin o superadmin | Igual que el póster, en `backdropUrl`: 1280 × 720 (16:9), `titulos/<id>/backdrop-<timestamp>.webp` (DF39) | 400, 401, 403, 404, **409**, 503 (los mismos) |
| DELETE | `/api/titulos/:id/poster` | admin o superadmin | 204: `posterUrl` sin valor y, si era nuestro, se borra de R2; una URL externa solo se desvincula. Sin póster, 204 igual. Anda aunque R2 no esté configurado (solo saca la URL) | 400, 401, 403, 404, **409** título de TMDB |
| DELETE | `/api/titulos/:id/backdrop` | admin o superadmin | Igual que el póster, sobre `backdropUrl` | 400, 401, 403, 404, **409** |
| GET | `/api/titulos/tmdb/:type/:tmdbId` | Público (`optionalAuth`) | 200 si ya está en el catálogo y activo (o es admin); 201 si se trajo de TMDB y se guardó ahora (operación del sistema, DF14) | 400 `type` distinto de `movie`/`series` o `tmdbId` no entero positivo; 404 no existe en TMDB, o está dado de baja y quien pide no es admin (no se reactiva solo) |
| GET | `/api/tmdb/buscar` | Público | 200 `{ data, meta }`. Query: `q` (obligatorio, 1–100), `type` (`movie`, `series` o `all`; default `all`, que usa `/search/multi` y descarta personas), `page` (1–500, default 1). Cada ítem: `{ type, tmdbId, title, originalTitle, overview, releaseDate, posterUrl, tmdbRating, localId }`; `localId` es el `_id` local si ya está en el catálogo **y activo**, si no `null`. `meta.total` y `totalPages` son los de TMDB, `limit` 20 | 400 sin `q` o query inválida |
| POST | `/api/tmdb/importar` | admin o superadmin | 200 con el resumen del import. Body estricto `{ movies, series }`: enteros de 0 a 200, al menos uno mayor que 0 | 400 Zod, 401, 403 (`user`) |
| GET | `/api/calificaciones` | Público (`optionalAuth`; el admin puede pedir `estado`) | 200 `{ data, meta }`: **reseñas** (solo las que tienen `review`) activas de títulos activos, de la más reciente a la más vieja, con `author` y `title`. Filtros: `titleId`, `userId`, `season`, `page`, `limit` | 400 query inválida (`titleId` mal formado, `estado` fuera de la lista) |
| GET | `/api/calificaciones/mias` | Logueado | 200 `{ data, meta }` con todas las del usuario (también las ocultas), de títulos activos, de la última modificada a la más vieja. Filtros: `watched`, `liked`, `watchlist`, `titleId` | 400, 401 |
| GET | `/api/calificaciones/titulo/:titleId/resumen` | Público (`optionalAuth`) | 200 `{ titleId, season, average, ratingsCount, watchedCount, likedCount, reviewsCount, distribution, mia }` (§3d). `?season=N` para una temporada | 400 id o `season` inválidos (temporada en película o inexistente), 404 título inexistente o inactivo (salvo admin) |
| PUT | `/api/calificaciones/titulo/:titleId` | Logueado | **Upsert** de la propia (por título y `season`): **201** si la crea, **200** si la actualiza. Body: `season?`, `score?`, `watched?`, `liked?`, `watchlist?`, `review?`, `hasSpoilers?`, `watchedAt?` | 400 Zod o temporada inválida, 401, 404 título inexistente o inactivo |
| GET | `/api/calificaciones/:id` | Público (`optionalAuth`) | 200 calificación con `author` y `title` | 400 id mal formado, 404 no existe, o está oculta / su título dado de baja (salvo dueño o admin) |
| PATCH | `/api/calificaciones/:id` | Dueño, admin o superadmin | 200 (parcial, sin `season`) | 400, 401, 403 (`user` sobre una ajena), 404 |
| DELETE | `/api/calificaciones/:id` | Dueño, admin o superadmin | **Dueño:** baja física, 204. **Admin sobre una ajena:** baja lógica (moderación), 200 con `active: false`; con `?permanente=true`, baja física, 204 | 400, 401, 403 (`user` sobre una ajena), 404 |
| PATCH | `/api/calificaciones/:id/restaurar` | admin o superadmin | 200 con `active: true`, `deletedAt: null`. Idempotente | 400, 401, 403, 404 |
| GET | `/api/listas` | Público (`optionalAuth`; solo un admin con `estado` ve también las privadas) | 200 `{ data, meta }`: **sin `estado`, solo listas públicas activas, para cualquier rol (admin incluido, DF34)**; con `estado=activas\|inactivas\|todas` y rol admin, todas las del estado pedido, privadas incluidas (moderación; las privadas ajenas, solo `_id`, `name`, `owner`, `isPublic`, `itemsCount` y `active`, DF35); un no admin que manda `estado` recibe igual solo las públicas activas (§3e), con `owner`, `itemsCount` y `posters`. Filtros: `ownerId`, `search` (nombre, regex escapada), `page`, `limit` | 400 query inválida |
| GET | `/api/listas/mias` | Logueado | 200 `{ data, meta }` con todas las del usuario (públicas, privadas y ocultas). `?contiene=<titleId>` suma `contains` a cada una | 400, 401 |
| GET | `/api/listas/:id` | Público (`optionalAuth`) | 200 detalle con `items` (sin títulos dados de baja) | 400 id mal formado, **404** no existe, es privada y no es de quien pide (admin incluido, DF35), u oculta (salvo dueño o admin) |
| POST | `/api/listas` | Logueado | **201** detalle. Body: `name`, `description?`, `isPublic?`, `items?` | 400 Zod (títulos repetidos, campo de más), 401, 404 título inexistente o inactivo |
| PATCH | `/api/listas/:id` | Solo el dueño | 200 detalle. Body: `name?`, `description?`, `isPublic?` (al menos uno). No toca `active` (una oculta que pasa a privada sigue oculta) | 400, 401, 403 (cualquier rol sobre una ajena que ve, admin incluido), 404 (también una privada ajena, admin incluido) |
| POST | `/api/listas/:id/items` | Solo el dueño | **201** detalle con el título agregado al final. Body: `titleId`, `note?` | 400 (Zod, lista llena o **el título ya está en la lista**), 401, 403 (ajena, admin incluido), 404 lista o título inexistente o inactivo |
| DELETE | `/api/listas/:id/items/:titleId` | Solo el dueño | 200 detalle | 400 id mal formado, 401, 403 (ajena, admin incluido), 404 (lista, o el título no estaba) |
| PUT | `/api/listas/:id/items/orden` | Solo el dueño | 200 detalle reordenado. Body: `{ titleIds }` | 400 (Zod, o no son exactamente los títulos visibles), 401, 403 (ajena, admin incluido), 404 |
| DELETE | `/api/listas/:id` | Dueño, admin o superadmin | **Dueño:** baja física, 204. **Admin o superadmin sobre una pública ajena:** baja lógica (moderación), 200 con `active: false`; con `?permanente=true`, baja física, 204 | 400, 401, 403 (`user` sobre una ajena que ve; admin y superadmin sobre una **privada** ajena, DF35), 404 |
| PATCH | `/api/listas/:id/restaurar` | admin o superadmin | 200 detalle con `active: true`, `deletedAt: null`. Idempotente. Solo listas públicas (o propias) | 400, 401, 403 (`user`; una **privada** ajena, DF35), 404 |
| GET | `/api/sesiones` | Logueado (cualquier rol) | 200 `{ data: Session[] }`: las sesiones **activas** (no vencidas: `expiresAt` > ahora) del usuario, la actual primero (`current: true`) y después de la más reciente a la más vieja. Cada una: `id`, `current`, `browser`, `os`, `deviceType` (`desktop` / `mobile` / `tablet`; `lib/user-agent.ts`, sin librerías; `null` si no se reconoce), `userAgent`, `ipAddress` (puede ser `null`), `createdAt`, `updatedAt` (última renovación), `expiresAt`. **Sin `token` ni `userId`** (DF37) | 401 |
| DELETE | `/api/sesiones/otras` | Logueado | 200 `{ revoked: n }`: cierra todas las propias menos la actual (0 si no había otras) | 401 |
| DELETE | `/api/sesiones/:id` | Logueado | 204: cierra otra sesión propia (`internalAdapter.deleteSession`) | 400 "Es tu sesión actual: para cerrarla usá Cerrar sesión", 401, 404 "Sesión no encontrada" (no existe, venció o es de otro usuario) |
| GET | `/api/sesiones/usuario/:userId` | admin, superadmin | 200 `{ data: Session[] }`: las sesiones activas de ese usuario, mismo formato que las propias (sin token; `current` solo es true si mira las suyas) (DF17) | 401, 403 (`user`: "No tenés permisos para realizar esta acción"; admin sobre un admin o superadmin: "Un administrador solo puede gestionar usuarios con rol usuario"), 404 "Usuario no encontrado" |
| DELETE | `/api/sesiones/usuario/:userId/:sessionId` | admin, superadmin | 204: cierra una sesión de ese usuario | 400 si es la actual de quien pide, 401, 403 (como el GET), 404 "Usuario no encontrado" o "Sesión no encontrada" (no existe, venció o es de otro usuario) |
| DELETE | `/api/sesiones/usuario/:userId` | admin, superadmin | 200 `{ revoked: n }`: cierra todas las de ese usuario (si es uno mismo, menos la actual) | 401, 403 (como el GET), 404 "Usuario no encontrado" |
| GET | `/api/docs` | Público | Swagger UI (DF18) | — |
| GET | `/api/docs/swagger.json` | Público | 200 especificación Swagger 2.0 | — |
| GET | `/api/auth/ok` | — | 200 `{ ok: true }` (healthcheck de Better Auth) | — |
| POST | `/api/perfil/contrasena` | Logueado (cualquier rol) | 204 sin body. Body `{ newPassword }` (8 a 128 caracteres): agrega la cuenta de email y contraseña ("credential") al usuario logueado con `auth.api.setPassword`, para que quien entró con GitHub/Google pueda entrar también con su email | 400 Zod, 400 "Tu cuenta ya tiene email y contraseña" (ya tiene cuenta credential), 401 |
| POST | `/api/perfil/avatar` | Logueado (cualquier rol) | 200 con el usuario (definición `User`) y la URL nueva en `image`. `multipart/form-data`, campo `avatar`: JPG, PNG o WEBP (verificado por los primeros bytes), máx. 2 MB. Sube a R2 (`avatars/<userId>/<uuid>.<ext>`), guarda solo la URL y borra la foto anterior si era nuestra (DF38) | 400 "Falta la imagen…", "La imagen tiene que ser JPG, PNG o WEBP", "La imagen no puede pesar más de 2 MB", "Mandá una sola imagen", 'La imagen va en el campo "avatar"' o "El archivo enviado no es válido"; 401; 503 "La subida de imágenes no está disponible en este momento" (R2 sin configurar) |
| DELETE | `/api/perfil/avatar` | Logueado (cualquier rol) | 204: `image` en null (vuelve la inicial) y, si era nuestra, se borra de R2; una foto de Google o GitHub solo se desvincula. Sin foto, 204 igual. Anda aunque R2 no esté configurado (solo saca la URL) | 401 |
| GET | `/api/config` | Público | 200 `{ googleEnabled }` (el front lo usa para mostrar u ocultar el botón de Google, porque no tiene `.env`) | — |
| GET | `/health` | — | 200 `{ status, uptimeSeconds, timestamp }` | — |
| * | `/api/auth/*` | Better Auth | sign-up/email, sign-in/email, sign-in/social, sign-out, get-session, update-user, list-accounts, link-social, callback/github, callback/google, admin/* (list-users, set-role, ban-user, unban-user, remove-user: **403** si el rol no tiene el permiso, ver §5). **Bloqueados para todos** (403 `USE_SESSIONS_API`, DF37): list-sessions, admin/list-user-sessions, admin/revoke-user-session, admin/revoke-user-sessions. Sus errores son `{ code, message }` | — |

PUT y PATCH: la consigna dice "PUT / PATCH". Implementamos **los dos** con la semántica correcta (PUT reemplazo completo, PATCH parcial). **El front edita con PUT**: el formulario siempre manda el objeto completo, y con PUT se puede borrar una sinopsis o un puntaje ya cargados (con PATCH, un campo omitido significa "no tocar"). PATCH queda disponible en la API. El **póster y el fondo no se editan por este PUT**: el formulario los reenvía tal cual están guardados y se suben o quitan con `PUT` / `DELETE /api/titulos/:id/poster|backdrop` (F7, DF39).

GET y QUERY: el **GET con query params es el obligatorio** (consigna) y es el que usa el front. `QUERY` es un extra que sigue al repo del profe: mismo service, mismo schema de filtros (en el body, con tipos nativos en vez de strings), y `QUERY` agregado a los métodos aceptados. Las dos rutas llaman al mismo `moviesService.list(filters)`.

### 4.2 Query params del listado (`GET /api/peliculas`)

| Param | Tipo | Default | Validación |
|---|---|---|---|
| `page` | int | 1 | `z.coerce.number().int().min(1)` |
| `limit` | int | 12 | `min(1).max(50)` |
| `search` | string | — | trim, 1–100; busca en `title` y `director` (regex escapada, case-insensitive) |
| `genre` | enum | — | uno de `GENRES` |
| `available` | `"true"` / `"false"` | — | se transforma a boolean |
| `minRating` | number | — | 0–10 |
| `sortBy` | enum | `createdAt` | `createdAt`, `title`, `releaseDate`, `rating`, `durationMinutes` |
| `sortOrder` | `asc` / `desc` | `desc` | — |
| `estado` | `activas` / `inactivas` / `todas` | `activas` | Solo para admin y superadmin (la ruta lee la sesión con `optionalAuth`). Sin sesión o con `user` se ignora y se ven las activas. Un valor fuera de la lista da 400. En QUERY va en el body |

`mine` (filtro del TP2) **ya no existe** (F1): el schema no es estricto, así que `?mine=true` se ignora (200 con el listado completo, sin 400). `createdBy` no se usa como filtro ni como permiso.

**Query params de `GET /api/titulos`:** `page` (default 1), `limit` (1–50, default 12), `search` (1–100; regex escapada sobre `title` y `originalTitle`), `type` (`movie` / `series`), `genre` (uno de `TITLE_GENRES`; "contiene"), `featured` (`"true"` / `"false"`), `sortBy` (`createdAt`, `title`, `releaseDate`, `tmdbRating`; default `createdAt`, con `_id` de desempate), `sortOrder` (default `desc`) y `estado` (`activas` / `inactivas` / `todas`, sin default en el schema: el service usa `activas`; `inactivas` y `todas` solo para admin y superadmin, para el resto se ignora y se ven las activas; un valor fuera de la lista da 400 para cualquier rol). Misma convención que películas (`estado` y `?permanente=true`). Schema no estricto: un parámetro desconocido se ignora.

**Express 5:** `req.query` es un getter de solo lectura. **No se puede reasignar.** `validateQuery` guarda el resultado en `res.locals.query`, y el controller lo lee de ahí.

Respuesta:

```json
{
  "data": [ { "_id": "...", "title": "...", "...": "..." } ],
  "meta": { "total": 37, "page": 1, "limit": 12, "totalPages": 4 }
}
```

### 4.3 Formato de errores

Uno solo en toda la API (el repo del profe mezcla dos):

```json
{ "success": false, "error": { "message": "Texto claro en español", "details": { "title": ["El título es obligatorio"] } } }
```

`details` solo aparece en los 400 de Zod (`z.flattenError(err).fieldErrors`). Los errores de Zod que no son de un campo (un campo desconocido como `createdBy`, o "Hay que mandar al menos un campo") van bajo la clave `_general`. Mensajes en español y claros (locale `es` de Zod + mensajes propios).

Un body que no es JSON válido responde 400 "El JSON enviado no es válido".

| Caso | Status | message |
|---|---|---|
| Zod falla | 400 | "Los datos enviados no son válidos" + `details` |
| id no es ObjectId | 400 | "El id no es válido" |
| No existe | 404 | "Película no encontrada" |
| Sin sesión | 401 | "Sesión requerida" |
| Rol no habilitado para la ruta (ej.: `user` escribiendo películas) | 403 | "No tenés permisos para realizar esta acción" |
| Error inesperado | 500 | "Error interno del servidor" (el detalle va a `console.error`, nunca al cliente) |

### 4.4 Middlewares de escritura (orden)

```ts
const onlyAdmin = [authMiddleware, requireRole(...ADMIN_ROLES)]; // ADMIN_ROLES = ["admin", "superadmin"] (lib/roles.ts)
router.post("/", onlyAdmin, validateBody(createMovieSchema), createMovie);
router.put("/:id", onlyAdmin, validateBody(createMovieSchema), replaceMovie);
router.patch("/:id", onlyAdmin, validateBody(updateMovieSchema), updateMovie);
router.delete("/:id", onlyAdmin, validateQuery(deleteMovieQuerySchema), deleteMovie); // ?permanente=true → física
router.patch("/:id/restaurar", onlyAdmin, restoreMovie);
```

**Permisos de películas (DF08, F1).** Como en la clase (`requireRole("admin")`): sin sesión → **401** (`authMiddleware`); con sesión y rol `user` → **403** (`requireRole`), antes de validar el body o buscar la película; admin y superadmin → validación (400) → 404 si no existe → modificar. El permiso depende **solo del rol**: no hay regla de dueño (se borró `lib/ownership.ts`). `createdBy` se sigue guardando como dato de quién la cargó (el `author` de las respuestas). GET, QUERY y GET `/:id` son públicos con `optionalAuth` (leen la sesión si existe, sin exigirla) solo para saber si quien pide es admin (`isAdmin` de `lib/roles.ts`) y puede ver inactivas.

**Baja lógica y física (DF10, DF27, F1).** Toda la lógica vive en el service: `listMovies(input, canSeeInactive)` arma el filtro de estado (`activas` = `{ active: { $ne: false } }`, `inactivas` = `{ active: false }`, `todas` = sin filtro) junto con los demás filtros, así la paginación cuenta bien; `findMovieById(id, includeInactive)`; `deactivateMovie`, `restoreMovie` y `deleteMovie` (física). Las rutas de escritura buscan **incluyendo** las inactivas (el admin puede editar, restaurar o borrar definitivamente una dada de baja). El repo del profe no tiene baja lógica (su DELETE es físico), por eso se sigue DF27.

| | `user` | `admin` | `superadmin` |
|---|---|---|---|
| Leer catálogo y detalle | ✅ (también sin sesión) | ✅ | ✅ |
| Crear, editar y borrar películas (baja lógica, física y restaurar) | ❌ 403 | ✅ todas | ✅ todas |
| Ver películas inactivas (lista con `estado`, detalle) | ❌ (404 / se ignora) | ✅ | ✅ |
| Ver la lista de usuarios | ❌ | ✅ (sin los superadmin) | ✅ (todos) |
| Dar de baja, reactivar, eliminar usuarios | ❌ | Solo usuarios con rol `user` (si no, 403) | Todos menos él mismo |
| Cambiar roles | ❌ | Solo `user` → `admin` (cualquier otro caso, 403) | Todos menos él mismo |
| Ver y cerrar **sus propias** sesiones (`/api/sesiones`) | ✅ | ✅ | ✅ |
| Ver y cerrar sesiones de otros (`/api/sesiones/usuario/:userId`) | ❌ 403 | Solo de usuarios con rol `user` (o las propias); si no, 403 | Todas |

## 5. Better Auth (backend)

`src/lib/auth.ts`, basado en el del profe:

- `baseURL: requireEnv("BETTER_AUTH_URL")`: es la URL **del front**.
- `database: mongodbAdapter(client.db(), { client })`.
- `emailAndPassword: { enabled: true }` (mínimo 8 caracteres por defecto).
- `socialProviders.github` (obligatorio) y `socialProviders.google` (opcional, solo si están las variables `GOOGLE_*`; si faltan, no se registra el provider y el botón de Google se oculta).
- **Control de acceso (F8c)**, `src/lib/permissions.ts`: `createAccessControl(defaultStatements)` y tres roles sobre los usuarios: `superadmin` = `adminAc.statements` (permisos completos), `admin` = `{ user: ["list", "set-role", "ban", "delete"] }` (F12 sumó `set-role`; el hook limita a qué rol puede ascender), `user` = `{ user: [] }`. Las sesiones de otros no usan este control: van por `/api/sesiones/usuario/:userId` (DF17). Lo aplica Better Auth en cada endpoint `/api/auth/admin/*`: un `user` que llame cualquiera de ellos recibe **403**, aunque salte el front. Banear/eliminarse a uno mismo lo rechaza el propio plugin (400).
- **Hook sobre el usuario objetivo (F8d)**, `src/lib/user-management-guard.ts`, registrado con `hooks.before` + `createAuthMiddleware`: el permiso dice qué acciones puede hacer cada rol, pero no sobre quién. Antes de `/admin/set-role`, `ban-user`, `unban-user` y `remove-user` el hook busca al usuario objetivo y aplica: (1) nadie puede cambiarse su propio rol (**400** "No podés cambiarte el rol a vos mismo"); (2) si quien llama es `admin` y el objetivo no tiene rol `user` (admin o superadmin), **403** "Un administrador solo puede gestionar usuarios con rol usuario". (3, F12) si quien llama es `admin` y la acción es `set-role`, el rol nuevo tiene que ser exactamente `"admin"` (el objetivo ya pasó la regla 2, o sea es `user`): cualquier otro rol (`superadmin`, `user`, un array) da **403** "Un administrador solo puede ascender usuarios a administrador". El superadmin no tiene las reglas 2 y 3. Sin sesión o sin `userId`, el hook no hace nada y responde el endpoint (401/400). Un usuario dado de baja no puede iniciar sesión (`BANNED_USER`) y se le cierran las sesiones abiertas. Eliminar un usuario no toca sus películas (`createdBy` queda como string): el autor sale con `username` y `name` en `null`. **(F6, DF37)** El hook además **bloquea para todos** (403 `{ code: "USE_SESSIONS_API", message: "Las sesiones se gestionan desde /api/sesiones" }`, antes de mirar la sesión) `/list-sessions`, `/admin/list-user-sessions`, `/admin/revoke-user-session` y `/admin/revoke-user-sessions`, que devuelven o piden tokens.
- **Usuario eliminado (F6, DF36):** `databaseHooks.user.delete.after` en `lib/auth.ts` llama a `deletePrivateListsOf(user.id)` (`lists.service.ts`): borra sus listas **privadas**. Sus calificaciones y listas públicas quedan con el autor / dueño vacío (`emptyUser`: `{ id, name: null, username: null, image: null }`) y el front muestra "Usuario eliminado". Si la limpieza falla, el usuario igual se elimina y el error va a `console.error`. Dar de baja (ban) no toca datos.
- **Foto de perfil (F7, DF38):** el mismo hook borra de R2 todo `avatars/<userId>/` del usuario eliminado. `user-management-guard` rechaza `image` en `/update-user` y en `/admin/update-user` (400 `USE_AVATAR_API`): la foto se sube y se quita solo por `/api/perfil/avatar`. Cliente de R2 en `lib/r2.ts` (valida las 5 variables al arrancar; sin ellas, `r2Enabled = false` y la subida da 503), archivos en `services/avatar.service.ts` y multer en `middlewares/upload.ts`.
- **Sesiones (F6, DF17, DF37):** se ven y se cierran solo por `/api/sesiones` (§4.1), identificadas por id: las propias y, para admin y superadmin, las de otro usuario (`/usuario/:userId`). `sessions.service.ts` usa `auth.$context` → `internalAdapter.listSessions(userId, { onlyActiveSessions: true })` y además filtra `expiresAt > ahora` (una vencida no se lista ni se cierra: 404), `findUserById` (el dueño y su rol, para la regla del admin) y `deleteSession(token)`: el token nunca sale del servidor. `authMiddleware` y `optionalAuth` dejan `req.sessionId` (el id de la sesión del pedido) para marcar la actual (`current`) y no dejar cerrarla por acá (400). No se usan `/api/auth/list-sessions` (exige sesión de menos de 24 h: `freshAge` por defecto) ni los de sesiones del plugin admin (bloqueados). La IP la toma Better Auth de `x-forwarded-for` solo si tiene un único valor: detrás del rewrite de Render puede quedar `null`. Sin `cookieCache`, una sesión cerrada deja de valer en el siguiente pedido.
- `account.accountLinking: { enabled: true, trustedProviders: ["github", "google"], allowDifferentEmails: true }`. Con `trustedProviders`, entrar con GitHub/Google con el mismo email de una cuenta existente las une sin `account_not_linked`. Con `allowDifferentEmails`, un usuario **ya logueado** puede vincular desde `/perfil` (`linkSocial`) una cuenta de GitHub/Google que tiene otro email (Better Auth advierte que esto puede facilitar toma de cuentas: solo aplica al vínculo manual con sesión iniciada).
- `mapProfileToUser`: GitHub separa `profile.name` en `firstName` (primera palabra) y `lastName` (el resto); Google usa `given_name` y `family_name`. **No se genera username**: lo completa el usuario en `/perfil`. Solo aplica a cuentas nuevas (no completa las ya creadas).
- `plugins: [admin({ ac, roles, defaultRole: "user", adminRoles: ["admin", "superadmin"] }), username({ minUsernameLength: 3, maxUsernameLength: 30, usernameValidator: /^[a-zA-Z0-9_.]+$/, displayUsername: false })]`. El plugin guarda `username` normalizado a minúsculas y único (error `USERNAME_IS_ALREADY_TAKEN`). El login sigue siendo **por email** (el plugin expone `/sign-in/username`, pero el front no lo usa).
- `user.additionalFields`: `firstName` y `lastName` (string, `required: false`, `input: true`, para no romper el alta por GitHub/Google; el registro por email los exige en el Zod del front). El registro manda `name = "firstName lastName"`. Los usuarios de GitHub/Google no tienen `username`, `firstName` ni `lastName`: para mostrarlos se usa su `name`.
- En `server.ts`: `app.all("/api/auth/*splat", toNodeHandler(auth))` **antes** de `express.json()`.
- Producción (F10 prep, ver `docs/DEPLOY.md`): `baseURL = BETTER_AUTH_URL` (la URL del **front**); `trustedOrigins: [origen de esa URL]` (el navegador manda `Origin` = front a través del rewrite); `advanced.useSecureCookies` solo si la URL empieza con `https://`. No se usa `trust proxy`: el código no lee `req.ip` ni `req.secure`. El back escucha en `process.env.PORT`; `npm run build` → `dist/`, `npm start` → `node dist/server.js`.

## 6. Frontend

### 6.1 Rutas

| Ruta | Página | Acceso | Layout |
|---|---|---|---|
| `/` | redirect a `/titulos` | — | — |
| `/titulos` | `TitlesCatalog` (F3): encabezado de marca ("CineBox" + bajada; "Crear cuenta" si no hay sesión), carrusel **Destacados** (`featured=true`, mejor puntuados primero, hasta 20; no se muestra si no hay) y el **Catálogo**: pestañas Todo / Películas / Series (`TypeFilter`, `?type=`), género (`?genre=`), orden (`?sortBy=&sortOrder=`), grilla de pósters de 2 / 3 / 4 / 6 columnas, 24 por página. La búsqueda vive en `/buscar` | Pública | Sí |
| `/titulos/:id` | `TitleDetail` (F3, rediseñado en F4 al estilo Glynbox). **1. Card del título** (una sola, con el backdrop de fondo y un degradado oscuro): póster a la izquierda (badge "SERIE") y, a la derecha, título y original (si es distinto), ★ puntaje TMDB · duración (películas) o "N temporadas · N ep." (series, `seasonsSummary`, sin duración) · año · tipo, géneros (`Chip`), **Sinopsis** (barra dorada + texto) y **Datos** como lista simple de pares etiqueta / valor (`dl` en 2 columnas, 4 desde `lg`, sin cards): Dirección / Creadores, Estreno / Primer episodio, Duración (en series, "Duración promedio por episodio", o "Sin datos" si TMDB no la tiene), Idioma original (`originalLanguage` con `Intl.DisplayNames(["es"], { type: "language" })` y mayúscula inicial: `en` → "Inglés"; un código desconocido se muestra tal cual), País / Países (`originCountries` unidos por coma), Cadena / Cadenas (solo series, `networks` unidos por coma) y "En CineBox: 👁 N la vieron" (`watchedCount` del resumen). Idioma, país y cadena no se muestran si faltan (títulos manuales o sin resincronizar). En celular, una columna: póster arriba centrado y el resto abajo, en el mismo orden. Un admin ve un título inactivo con el aviso "Inactivo: no aparece en el catálogo público". **2. Temporadas** (solo series): sección propia con `SectionTitle` y los chips T1…Tn (`SeasonChips`, scroll horizontal, llevan a `/titulos/:id/temporada/:n`), inmediatamente debajo de la card. **3. Tu calificación** (`MyRatingSection`, de la película o la serie completa, sin selector de temporada): con sesión, `RatingActions` (botones redondos con ícono y texto: Me gusta, Ya la vi, Para ver —toggles con `aria-pressed`, dorados si están prendidos, que se guardan al tocarlos con un `PUT` de ese solo campo—, Agregar a lista —abre `AddToListModal` (F5)— y Compartir: `navigator.share` y, si no existe, copia el link con un toast) y `RatingEditor` ("Tu nota": `Stars` lg que se guardan al tocarlas, tocar la misma la saca; reseña con contador /2000, "Tiene spoilers", "¿Cuándo la viste?" si está vista, "Guardar reseña" y "Borrar mi calificación" con modal rojo; aviso ámbar si un moderador la ocultó); sin sesión, `LoginToRate` ("Iniciá sesión para calificar" → `/login` con `state.from`, vuelve al título). **4. Reparto** (top 15 en `Carousel`: `Avatar` lg con la foto de TMDB (`cast[].profileUrl`, w185) y, si no hay o no carga, la inicial; nombre y personaje). **5. Dónde verla en Argentina** (logos lazy de las plataformas con suscripción; sin datos, un texto). **6. Calificaciones de la comunidad** (`CommunityRatings`, `section#calificaciones`): `RatingSummaryCard` (promedio / 5 con `Stars` lg, cantidad, "La vieron", "Les gusta" y barras de 5 a 0,5) y las reseñas de todas las temporadas (`ReviewList` + `ReviewCard`, 5 por página, badge de temporada, spoilers borrosos con "Mostrar spoiler", "Usuario eliminado"; en las propias "Editar" —la de una temporada lleva a su página, la otra a Tu calificación— y "Borrar"; vacío: "Todavía no hay reseñas. ¡Sé el primero!"). "← Volver" regresa a la lista de origen (`state.from`) o al catálogo. 404 / 400 → `NotFound`. `CopyId` al pie | Pública | Sí |
| `/titulos/:id/temporada/:n` | `TitleSeason` (F4): breadcrumb "← Volver" (atrás en el historial; si se entró directo, al detalle) / título (link) / Temporada N; `SeasonChips` con la actual en dorado (`aria-current`); póster de la serie con badge "TN", "Temporada N", el nombre de TMDB si es distinto, estreno y cantidad de episodios (de `seasons`); "Tu nota de la temporada N" (`MyRatingSection` con `season = n`, sin los botones redondos); "Calificaciones de la temporada" (resumen con `?season=n`) y "Reseñas de esta temporada" (`GET /calificaciones?titleId=&season=n`). Sin episodios. Película, temporada inexistente o `:n` que no es un entero → `NotFound`. Todo lo que depende de la temporada va en un contenedor con una sola `key` (`id-n`): al cambiar de chip (misma ruta, mismo componente) se desmonta el bloque anterior y se monta el nuevo. Regla para todo el front: dos hermanos nunca comparten `key` (React deja elementos viejos apilados) | Pública | Sí |
| `/buscar?q=&type=&page=` | `Search` (F3): input con debounce de 300 ms (escribe `?q=` con `replace`) y `TypeFilter`. **En CineBox**: `GET /api/titulos?search=` (12, mejor puntuados). **Más resultados en TMDB**: `GET /api/tmdb/buscar` con paginación (`?page=`), sin repetir lo que ya aparece arriba. Un resultado con `localId` linkea al detalle; sin `localId`, la card es un botón que llama a `GET /api/titulos/tmdb/:type/:tmdbId` (spinner sobre el póster) y navega al detalle con el `_id` devuelto; un error se muestra en un `role="alert"`. Sin texto: estado vacío "¿Qué querés calificar?" | Pública | Sí |
| `/peliculas`, `/peliculas/:id` | Redirects (loader) a `/titulos` y `/titulos/:id`: las películas migradas conservan su `_id`, así los links viejos siguen andando | — | — |
| `/login` | `Auth` con la pestaña **Ingresar** (`LoginForm`): email y contraseña. Muestra los errores de vuelta del login social (`?error=<código>`) | Pública (si hay sesión, redirige) | No (`AuthCard`: logo + footer) |
| `/register` | `Auth` con la pestaña **Crear cuenta** (`RegisterForm`): nombre de usuario, nombre, apellido, email, contraseña + confirmación | Pública (si hay sesión, redirige) | No (`AuthCard`) |
| `/completar-perfil` | `CompleteProfile`: email (solo lectura), nombre y apellido (precargados desde GitHub/Google, editables, obligatorios) y nombre de usuario (obligatorio). "Guardar y continuar" → `authClient.updateUser` → catálogo (recarga completa). Es la única pantalla que se ve sin username; tiene "Cerrar sesión". Sin sesión → `/login`; con username → `/titulos` | Logueado sin username | No |
| `/listas` | `Lists` (F5, DF34): **"Listas de la comunidad"** (subtítulo "Listas públicas creadas por los usuarios de CineBox"), la vista pública del modelo List: listas **públicas** (`GET /listas`, 12 por página) en grilla de `ListCard` (1 columna en 375 px; 2 / 3 / 4 desde `sm` / `lg` / `xl`): portada en mosaico 2x2 con los primeros 4 pósters (celdas vacías si hay menos; ícono si no hay ninguno), nombre, dueño (`ListOwnerTag`: `Avatar` + `@username`; "Usuario eliminado" si se borró la cuenta) y cantidad de títulos; candado si es privada (solo la ve un admin acá) y badge ámbar si está oculta. Búsqueda por nombre con debounce de 300 ms (`?q=`, `replace` en el historial; el input sigue a la URL con "Atrás") y paginación (`?page=`). Con sesión, "+ Crear mi lista" (`ListFormModal`, pública o privada). **Mis listas marcadas:** si la lista es del usuario logueado (`list.ownerId === session.user.id`, cualquier rol, admin incluido), la card tiene borde dorado de 2 px (`border-gold` + `ring-1`, sin correr el layout) y un botón redondo de 32 px en la esquina superior derecha de la portada (fondo negro semitransparente con blur, `PencilIcon` dorado, `aria-label="Editar mi lista"`, `title="Tu lista"`, foco visible dorado) que abre `ListFormModal` en modo edición sin navegar; el botón es hermano del `<Link>` (no hijo: un botón adentro de un link es HTML inválido) y el resto de la card navega al detalle. Al guardar, `updateList` invalida `Lists` y la grilla se refresca. Sin sesión o en listas ajenas, la card no cambia (`ListCard` recibe `onEdit` solo para las propias; en el perfil no se usa). Estados de carga (skeletons), vacío (sin listas, o sin resultados con "Ver todas las listas") y error con Reintentar | Pública | Sí |
| `/listas/:id` | `ListDetail` (F5): "← Listas"; card con nombre (`h1`), badge Pública / Privada, descripción, dueño, cantidad y "Actualizada el …"; "Compartir" (`hooks/useShare.ts`: `navigator.share` o copia el link con un toast, el mismo que usa el detalle del título). Títulos en `ol`, en el orden de la lista: posición en dorado, póster (link), nombre (link al título), año · tipo y la nota (borde dorado, itálica). **Si es del usuario logueado** (`session.user.id === ownerId`): "Editar" (`ListFormModal`: nombre, descripción con contador /500 y visibilidad, RHF + Zod), y por título flechas **↑ / ↓** (`PUT /items/orden` con el orden nuevo; deshabilitadas en los extremos y mientras se guarda) y "Quitar" (con toast); "Borrar lista" (modal rojo → baja física, toast y vuelve a `/perfil?actividad=listas`). Aviso ámbar si un moderador la ocultó (solo la ven su dueño y el admin). Un admin que mira una lista ajena no ve botones de edición. **404 / 400 → `NotFound`** (privada ajena, oculta o inexistente: el backend responde 404 sin revelar si existe). `refetchOnMountOrArgChange` porque depende de quién está logueado | Pública | Sí |
| `/perfil` | `Profile`: arriba, **la foto** (F7, DF38, `AvatarUploader`): `Avatar` `xl` (96 px) con un botón redondo dorado de cámara ("Subir foto de perfil" / "Cambiar foto de perfil", abre el selector de archivos nativo, que queda fuera del orden de Tab) y, si tiene foto, "Quitar foto" con `ConfirmDialog` rojo. Al elegir un archivo: valida en el cliente tipo (JPG, PNG, WEBP) y tamaño (2 MB) con toast si no sirve; lo recorta con canvas a un **cuadrado centrado de 512 × 512** y lo exporta como **WEBP** (JPG sobre `surface` si el navegador no genera WEBP), lo que descarta EXIF/GPS (`lib/avatar-image.ts`); muestra la vista previa con spinner ("Subiendo foto...", `aria-busy`) y lo manda como multipart en el campo `avatar` (`uploadAvatar`). Al terminar: toast ("Foto de perfil guardada" / "actualizada" / "quitada") y `useSession().refetch()`: el avatar nuevo aparece en el header y el perfil sin recargar; reseñas y listas, porque las mutations invalidan `Ratings` y `Lists`. Errores del back en toast: 400 con el mensaje del back, 413 "La imagen es demasiado grande: el máximo es 2 MB", 503 "La subida de fotos no está disponible en este momento. Probá más tarde.", 401 "Tu sesión venció…". Datos en modo lectura. Lápiz junto a "Usuario" y junto a "Nombre" (nombre + apellido): abre un `Modal` con el/los campos (RHF + Zod, "Guardar cambios" / "Cancelar") y guarda con `authClient.updateUser` (`name = "Nombre Apellido"`); error de username en su campo. Email y rol: solo lectura, sin lápiz. Cuentas vinculadas: "Vincular GitHub" / "Vincular Google" (`linkSocial`, Google solo si `googleEnabled`) y, si no tiene cuenta `credential`, "Email y contraseña — Agregar" (modal con contraseña + confirmación → `POST /api/perfil/contrasena`: "Vas a poder entrar con <email> y esta contraseña"). Después, **Mis sesiones** (F6, `SessionManager` sin `userId`, `GET /api/sesiones`): contador "N sesiones abiertas" y una fila por sesión con ícono según `deviceType` (computadora, celular, tablet o "?" si no se reconoce, con el tipo como texto para lectores de pantalla), "Navegador en Sistema" ("Opera en Windows"; si falta todo, "Dispositivo desconocido", con el User-Agent crudo en el `title`), "Inició hace…", "Última actividad: hace…" (`formatRelative` con `Intl.RelativeTimeFormat("es")`, en `<time>` con la fecha exacta en el `title`) e IP si se conoce. La actual va primero, resaltada en dorado con el badge **"Esta sesión"** y sin botón (se cierra con "Cerrar sesión"); las demás tienen **"Cerrar"** (directo, con toast "Sesión cerrada: …"). **"Cerrar todas las demás"** (rojo) pide confirmación en un `ConfirmDialog` ("Esta sesión sigue abierta") y avisa con un toast cuántas cerró. Skeleton al cargar, `ErrorState` con "Reintentar" y vacío con `EmptyState`. Abajo, **Mi actividad** (`MyActivity`, F4): pestañas Vistas / Me gusta / Para ver (`GET /calificaciones/mias?watched|liked|watchlist=true`, grilla de pósters con badge "T2" si es de una temporada, estrellas y ♥), Reseñas (`GET /calificaciones?userId=`, solo las públicas) y **Mis listas** (F5, `MyLists`: `GET /listas/mias`, grilla de `ListCard` con candado en las privadas y "+ Nueva lista", que al crearla lleva a su detalle), 12 por página; pestaña y página en la URL (`?actividad=&pagina=`). En celular la tira de pestañas scrollea de costado y se mueve sola hasta la activa (sin scrollear la página) | Logueado | Sí |
| `/admin` | `AdminTitles` (`TitleManager`, F3): ABM de **todos** los títulos, con pestañas **Activas / Inactivas / Todas** (`?estado=`; activas es el default y no se escribe), búsqueda con debounce (título u original), tipo y género, 20 por página. Columnas: título (link al detalle), tipo, año, géneros, origen (TMDB / Manual), **Destacado** (toggle ★ con `aria-pressed` → `PATCH { featured }`; deshabilitado en inactivos), estado y acciones. Fila activa: "Editar" y "Dar de baja". Fila inactiva: badge "Inactivo" con la fecha de baja, "Restaurar" (sin confirmación) y "Eliminar definitivamente". "+ Nuevo título" (alta manual) e "Importar de TMDB" (`TmdbImportDialog`: películas y series de 0 a 200, al menos una > 0 → `POST /api/tmdb/importar`, y muestra el resumen: pedidas, encontradas, nuevas, actualizadas, salteadas, con error y segundos). Única pantalla con acciones de escritura sobre títulos | admin o superadmin | Sí |
| `/admin/usuarios` | `AdminUsers`: listado (usuario, nombre, email, rol, estado). **Superadmin:** ve a todos; en cada fila (menos la suya, sin acciones) select de rol (`setRole`), "Dar de baja" / "Reactivar" (`banUser` / `unbanUser`) y "Eliminar" (`removeUser`), también sobre admins. **Admin:** no ve filas de superadmin (`listUsers` con `filterField: "role"`, `filterOperator: "ne"`, `filterValue: "superadmin"`, más un filtro de respaldo en el front); acciones de baja / reactivar / eliminar solo en filas con rol `user`; en esas mismas filas, select de rol con **Usuario / Administrador** (F12: solo puede ascender; en el resto de las filas, el rol es texto). Ambos ven la columna Estado. Cambiar rol, dar de baja y eliminar piden confirmación en un modal (reactivar no). **Sesiones (F6, DF17):** botón "Sesiones" en las filas de rol `user` (admin) o en todas, la propia incluida (superadmin); abre un `Modal` grande "Sesiones de @usuario" con el mismo `SessionManager` (con `userId`: `GET /api/sesiones/usuario/:userId`), "Cerrar" en cada una y "Cerrar todas" con confirmación (si el superadmin mira las suyas, la actual queda marcada "Esta sesión", sin botón, y el botón dice "Cerrar todas las demás"); "Volver" o Escape cierra el panel | admin o superadmin | Sí |
| `/admin/resenas` | `AdminReviews` (`ReviewManager`, F4): moderación de reseñas con pestañas **Activas / Ocultas / Todas** (`?estado=`, igual que títulos), filtro por título (búsqueda con debounce sobre `GET /titulos?search=&estado=todas`; elegir uno pone `?titleId=` y aparece como chip con ✕), 20 por página. Columnas: título (link, y la temporada si es de una), autor (`Avatar` + nombre + @usuario; "(vos)" en las propias), puntaje, extracto (120 caracteres, badge "Spoiler"), fecha, estado y acciones. Fila activa: "Ocultar" (modal ámbar → `DELETE /calificaciones/:id`, baja lógica). Fila oculta: "Restaurar" (sin confirmación) y "Eliminar definitivamente" (modal rojo → `?permanente=true`). En las reseñas **propias** del admin solo hay "Eliminar definitivamente": el DELETE del dueño siempre es físico. Resultado en toasts | admin o superadmin | Sí |
| `/admin/listas` | `AdminLists` (`ListManager`, F5): moderación de listas con pestañas **Activas / Ocultas / Todas** (`?estado=` en la URL; a la API se manda **siempre**, también en Activas, porque sin `estado` `GET /listas` es la vista pública y no trae privadas, DF34) y búsqueda por nombre con debounce (`?q=`), 20 por página. Aparecen también las **privadas**, pero las ajenas con lo mínimo (DF35; `getModerationLists`, tipo `ModerationListRow`, `hasFullData` las distingue). Aviso arriba: "Las listas privadas son de su dueño…". Columnas: nombre (link al detalle; sin link en una privada ajena, cuyo detalle es 404), dueño (`ListOwnerTag`; "(vos)" en las propias), visibilidad (candado si es privada), cantidad de títulos, estado (Visible / Oculta, con la fecha si llegó) y acciones. **Pública ajena** activa: "Ocultar" (modal ámbar → `DELETE /listas/:id`, baja lógica); oculta: "Restaurar" (sin confirmación) y "Eliminar definitivamente" (modal rojo → `?permanente=true`), para admin y superadmin. **Privada ajena:** candado y "Privada · solo el dueño", sin botones. **Propia del admin:** "Tuya · se gestiona desde la lista", sin botones. **Sin editar**: el backend da 403 sobre listas ajenas. Resultado en toasts | admin o superadmin | Sí |
| `/privacidad` | `Privacy`: texto corto de privacidad (datos que se guardan: email, nombre, apellido, usuario y contraseña cifrada; para qué; no se comparten; cómo pedir la baja a un admin). Link "Privacidad" en el footer (`Footer`, usado por el Layout y por `AuthCard`) | Pública, también sin username | Sí |
| `/descubrir`, `/que-veo-hoy`, `/comunidad` | `ComingSoon` (F2): una sola página reutilizable "Próximamente" con el nombre de la sección, un texto corto y "Volver al inicio". Se reemplazan cuando llegue cada fase (F10 Descubrir y ¿Qué veo hoy?, F12 Comunidad; la home estilo Glynbox es F9) | Pública | Sí |
| `*` | `NotFound` (incluye `/mis-peliculas`, que se eliminó en F1) | — | Sí |

**`ProfileGate`** (`router/ProfileGate.tsx`) envuelve todas las rutas menos `/completar-perfil` y `/privacidad`: con sesión y sin `username` redirige a `/completar-perfil` (cualquier ruta, incluido el catálogo). Mientras la sesión carga no bloquea nada, para que el catálogo público no espere.
**Layout (F2, DISENO §4, DF34)** (`layouts/Layout.tsx`; los ítems del menú, en `lib/nav.ts`), contenedor máximo de 1280 px (`max-w-7xl`) centrado:
- **Desktop (≥ 768 px):** barra superior fija (`sticky`) con la marca, `nav` "Principal" con Inicio (`/`, que hoy redirige al catálogo y desde F9 es la home), **Catálogo** (`/titulos`) y Listas (`/listas`), más Descubrir, ¿Qué veo hoy? y Comunidad desde 1024 px (entre 768 y 1024 px están en el menú del avatar); buscador (input desde 1280 px, que navega a `/buscar?q=…`; antes, ícono); con sesión, **"Mis listas"** (ícono + texto) y, a la derecha, avatar con menú (`UserMenu`: Perfil, Descubrir / ¿Qué veo hoy? / Comunidad por debajo de 1024 px, Admin solo para admin y superadmin según `lib/roles.ts`, Cerrar sesión) o "Ingresar" sin sesión. Mientras la sesión carga no se muestra ninguno de los dos.
- **Mobile (< 768 px):** header con la marca, botón de buscar, "Mis listas" (solo ícono, con nombre accesible) y el mismo avatar (así Cerrar sesión, Admin, Descubrir, ¿Qué veo hoy? y Comunidad siguen a mano), más una **barra inferior fija** con 5 íconos y texto (lo que entra en 375 px, por prioridad): Inicio, Catálogo, Buscar, Listas y Perfil (sin sesión lleva a `/login` y vuelve a `/perfil`).
- **"Mis listas"** (`MyListsButton`, DF34): abre un panel lateral (`<dialog>` nativo a la derecha, ancho máximo 384 px: Escape, clic afuera y la X lo cierran y el foco vuelve al botón) con las primeras 50 listas propias (`GET /listas/mias`): portada en miniatura (`ListCover`), nombre, candado si es privada, cantidad y aviso si un moderador la ocultó; cada una lleva a su detalle (la abierta, resaltada). Arriba, "+ Nueva lista" (cierra el panel y abre `ListFormModal`); abajo, "Ver en mi perfil" (`/perfil?actividad=listas`). Estados de carga, vacío y error. Activo en dorado. El contenedor tiene padding inferior (alto de la barra + `safe-area-inset-bottom`): ni el contenido ni el footer quedan tapados.
- Accesibilidad: cada `nav` con `aria-label`, `aria-current="page"` en el activo (lo pone `NavLink`), foco visible dorado. "Mis listas" tiene `aria-haspopup="dialog"` y `aria-expanded`. `UserMenu` es un disclosure (botón con `aria-expanded` + `aria-controls`, se recorre con Tab): cierra con Escape (devuelve el foco al avatar), con clic afuera y al elegir una opción.
- Íconos: SVG inline en `components/ui/icons.tsx` (no hay librería de íconos).
Login con cuenta dada de baja: "Tu cuenta fue dada de baja. Contactá a un administrador." (`BANNED_USER` en `lib/auth-errors.ts`).
Detalle de título: al pie, "ID: #<id>" con botón "Copiar" (`CopyId`, copia el ID sin el `#`), útil para probar la API.
Usuario común en `/admin` → `Navigate` a `/perfil` y aviso "No tenés permisos" (con `state`).
Ruta privada sin sesión → `/login` con `state.from`; después del login vuelve a esa ruta (`pages/Auth.tsx` lo lee y se lo pasa a `LoginForm` y al login social). Cambiar a "Crear cuenta" conserva ese `state`; el registro va al catálogo, como antes.
**Pantalla de autenticación (F2, DISENO captura 00-login).** `/login` y `/register` renderizan el mismo `pages/Auth.tsx` (mismo elemento: al cambiar de pestaña la tarjeta no se vuelve a montar y el foco del teclado sigue en la pestaña). `components/AuthCard.tsx`: fuera del Layout, logo `logo-cinebox-dark-bg.png` (64 px) arriba, una sola tarjeta en `surface` con borde (`max-w-md`, con margen lateral en mobile) y dos pestañas, **Ingresar** y **Crear cuenta** (activa en dorado sobre `gold-soft`). Pestañas accesibles: `role="tablist"` / `tab` / `tabpanel`, `aria-selected`, `aria-controls`, `tabIndex` solo en la activa; flechas izquierda / derecha, Inicio y Fin cambian de pestaña. Cada pestaña es su URL: el cambio usa `navigate(..., { replace: true, state })`, sin recargar ni sumar historial. Abajo del formulario, "o continuá con" Google (si `googleEnabled`) y GitHub (`SocialLogin`, botones "Continuar con …"), y "Volver al catálogo". Un `h1` solo para lectores de pantalla nombra la pestaña activa. La lógica de autenticación no cambió (mismos campos, schemas, Better Auth y login social); no existe "Olvidé mi contraseña". Errores: por campo en `danger` debajo del input (`FormField`) y el general del backend en `FormError` (`components/ui/`, `role="alert"`) arriba del botón; el submit es un `Button` con `loading` (spinner y deshabilitado: no hay doble envío).
Errores de username en el registro (ya usado, inválido, corto/largo) se muestran en el campo "Nombre de usuario", traducidos en `lib/auth-errors.ts`.

**Marca (F2, DF28).** La app se llama **CineBox**. Assets en `frontend/public/brand/` (`favicon.ico`, `favicon-32.png`, `apple-touch-icon.png`, `icon-192.png`, `icon-512.png`, `icon-clapper.png`, `logo-cinebox-dark-bg.png`, `logo-cinebox-light-bg.png`). `index.html`: título "CineBox", `lang="es"`, meta description, `theme-color` #0A0A0B, favicons y `site.webmanifest` (íconos 192 y 512, `display: standalone`). Header: `icon-clapper.png` (32 px, `alt=""`) + texto HTML "Cine**Box**" en Poppins 700 ("Box" en dorado), todo un link a `/` con `aria-label="CineBox, ir al inicio"`. Login y registro: `logo-cinebox-dark-bg.png` (64 px) arriba de la tarjeta.
**Tema (F2).** Modo oscuro único, tokens de `docs/DISENO.md` §1 en el `@theme` de `index.css`: `bg` #0A0A0B, `surface` #16161A, `surface-2` #1E1E24, `border` #26262C, `text` #F5F5F7, `muted` #A1A1AA, `gold` #E8AD33 (hover `gold-hover` #CF9727, fondo suave `gold-soft`), `on-gold` #0A0A0B, `danger` #EF4444, `success` #22C55E. Botón primario `bg-gold text-on-gold hover:bg-gold-hover`; links y activos `text-gold`; foco visible dorado global (`:focus-visible`). Tarjetas, modales e inputs en `surface` con borde `border`; texto secundario `muted`. Modales de baja: lógica en ámbar (`bg-amber-700` + blanco), física en `bg-danger` con texto `text-bg` (blanco sobre danger da 3.8:1, no pasa AA). Avisos: caja `bg-danger/10` + borde y texto `red-300` (8.6:1); los errores de campo van en `text-danger` (4.8:1 sobre surface). Tipografías de Google Fonts con `preconnect`: **Poppins** 600/700 (`--font-display`, títulos y marca) e **Inter** 400/500/600 (`--font-sans`, texto).
**Botones sociales (F12).** `SocialButton` (ícono SVG inline oficial de Google o GitHub + texto, ancho completo o compacto) y `SocialLogin` (separador "o continuá con" + botones, al pie de las dos pestañas de `AuthCard`). En Perfil → Cuentas vinculadas, cada cuenta vinculada muestra su ícono y las que faltan son botones "Vincular Google" / "Vincular GitHub".
**Componentes base (F2, DISENO §5)** en `components/ui/`, sin lógica de negocio y con los tokens del tema:
- `Button`: variantes `primary` (dorado), `secondary` (borde sobre fondo translúcido), `danger` y `warning` (ámbar); tamaños `sm` / `md`; `loading` (spinner + deshabilitado) y `disabled`; radio de 10 px. `buttonClasses()` (`button-classes.ts`) da las mismas clases para un `<Link>` con forma de botón. Lo usan `ConfirmDialog`, `TitleForm`, `TmdbImportDialog`, `ProfileEditModal`, `AddPasswordModal`, `Pagination`, "+ Nuevo título", "Importar de TMDB", los submits de login, registro y completar perfil, "Crear cuenta" e "Ingresar".
- `Chip` (pill; activo = dorado lleno; con `onClick` es un botón con `aria-pressed`), `Card`, `Skeleton` (bloque con `animate-pulse`, sin animación si el sistema pide menos movimiento), `SectionTitle` (barra vertical dorada + "Ver todo →" opcional), `Stars` (5 estrellas con medias, tamaños `sm` / `md` / `lg`; solo lectura con `role="img"`, o interactiva como `role="slider"`: flechas ±0,5, Inicio / Fin, hover que previsualiza, clic en la mitad de cada estrella y clic en el valor actual = sacarlo, `onChange(0)`), `Carousel` (scroll horizontal con snap; flechas desde 768 px que se apagan en los extremos).
- `Poster`: 2:3, radio de 10 px, imagen con `loading="lazy"`, placeholder con el tipo ("Película" / "Serie") si no hay imagen o no carga, badge de puntaje opcional arriba a la derecha (★ dorado sobre negro al 75 %) y badge de texto opcional arriba a la izquierda ("SERIE"). `TitleCard` (F3) lo usa con los dos badges; debajo van título y año · primer género. `TmdbResultCard` es la misma card para un resultado de TMDB (link si tiene `localId`, botón si no). `TitleCardSkeleton` tiene la misma forma; `TITLE_GRID_CLASS` es la grilla de 2 / 3 / 4 / 6 columnas.
- `EmptyState` (ícono, texto y acción) y `ErrorState` (`role="alert"`, mensaje del backend y "Reintentar" que llama a `refetch`).
- Catálogo: mientras carga, skeletons (con "Cargando catálogo..." solo para lectores de pantalla); vacío con filtros → "Limpiar filtros"; vacío sin filtros → "Todavía no hay … en el catálogo"; error → `ErrorState`. El carrusel de destacados tiene su skeleton y, si falla o no hay destacados, no se muestra (el catálogo sigue). Detalle: skeleton con la forma del hero, `ErrorState` con reintentar (el 404 / 400 sigue mostrando `NotFound`). Búsqueda: skeletons y `ErrorState` por separado para el catálogo y para TMDB. Panel: skeleton de filas, vacío según pestaña y filtros, error con "Reintentar".
- `SectionTitle` y `Carousel` los usa el catálogo (Destacados, Catálogo); la home (F9) y Descubrir (F10) los reutilizan.
- `Avatar` (DF33): foto de la cuenta (Google, GitHub o, desde F7, la subida) o, si no hay o no carga (`onError`), la inicial del nombre (o del email) en mayúscula, dorada sobre `gold-soft`. Tamaños `sm` (32 px), `md` (36 px), `lg` (64 px) y `xl` (96 px, la foto editable del perfil, F7); `referrerPolicy="no-referrer"` para las fotos de Google. Lo usan el botón y el encabezado de `UserMenu`, `/perfil`, la columna Usuario de `/admin/usuarios`, las reseñas del detalle y la columna Autor de `/admin/resenas`.
- **Toasts (F4):** `ToastProvider` (`components/ui/Toaster.tsx`, envuelve al router en `main.tsx`), contexto en `lib/toast.ts` y hook `useToast()` (`hooks/useToast.ts`): `showToast(mensaje, "success" | "error")`. Abajo a la derecha (a todo el ancho en celular), se van solos a los 4 s o con ✕, región `aria-live`. Éxito con borde dorado, error con borde rojo. Los usan los botones redondos, "Tu nota", la reseña, Compartir (link copiado) y las acciones de moderación.
**Footer (F12, F3, F6).** `Footer`: "© 2026 CineBox · Privacidad · Documentación de la API" (F6: `<a href="/api/docs">` común, no `Link`, porque la sirve el backend por el proxy / rewrite; abre en otra pestaña con `rel="noopener noreferrer"`) y, debajo, la atribución de TMDB (DF15): logo oficial (SVG de themoviedb.org, enlazado directo, con link a themoviedb.org) + "This product uses the TMDB API but is not endorsed or certified by TMDB." (`TMDB_LOGO_URL` y `TMDB_ATTRIBUTION` en `lib/titles.ts`). Chico y centrado, con `mt-auto` en un contenedor `min-h-screen flex flex-col` (main `flex-1`): queda pegado al fondo de la ventana y separado de las tarjetas.

### 6.2 Reglas

- `lib/api.ts`: `axios.create({ baseURL: "/api" })`. **Nunca** la URL del backend.
- `lib/auth-client.ts`: `createAuthClient({ plugins: [adminClient({ ac, roles }), usernameClient(), inferAdditionalFields(...)] })`, sin `baseURL`. `lib/permissions.ts` del front repite los roles del back solo para que el cliente acepte `superadmin`; el permiso real lo aplica el backend.
- Sesión: **solo** `useSession()`. Nada en `localStorage`.
- Datos: RTK Query, una sola API (`store/api.ts`, `cineboxApi`, F3) con `providesTags` / `invalidatesTags` (tags `Titles`, `TmdbSearch`, `Ratings`, `Lists` y `Sessions`). El listado recibe los filtros como argumento de la query, así cada combinación queda en su propia entrada de caché. Endpoints: `getTitles`, `getTitleById`, `createTitle`, `updateTitle` (PUT), `setFeatured` (PATCH `{ featured }`), `deleteTitle`, `deleteTitlePermanently`, `restoreTitle`, `searchTmdb`, `openTmdbTitle` (mutation sobre `GET /titulos/tmdb/:type/:tmdbId`, porque puede crear) e `importFromTmdb`, más `getAuthProviders` y `setPassword`. Calificaciones (F4, tipos en `types/rating.ts`): `getReviews` (`GET /calificaciones`), `getMyRatings` (`/mias`), `getRatingSummary` (`{ titleId, season }` → `/titulo/:id/resumen`), `upsertRating` (PUT), `updateRating` (PATCH), `deleteRating` (`{ id, permanente? }`) y `restoreRating`. Todas las lecturas proveen `Ratings` y todas las escrituras lo invalidan: al guardar o borrar se actualizan solos el resumen, las reseñas, Mi actividad y la moderación. `deleteTitlePermanently` también invalida `Ratings` (la baja física de un título se lleva sus calificaciones). El resumen (`hooks/useRatingSummary.ts`, compartido por Datos, Tu calificación y Comunidad: misma entrada de caché) y `/mias` usan `refetchOnMountOrArgChange` porque dependen de quién está logueado. Foto de perfil (F7): `uploadAvatar` (POST `/perfil/avatar` con `FormData`) y `deleteAvatar` (DELETE), que invalidan `Ratings` y `Lists` (ahí viene la foto de los autores y dueños). Sesiones (F6, tipos en `types/session.ts`): `getMySessions` (`GET /sesiones`), `revokeMySession` (`DELETE /sesiones/:id`), `revokeMyOtherSessions` (`DELETE /sesiones/otras`), `getUserSessions` (`GET /sesiones/usuario/:userId`), `revokeUserSession` (`{ userId, sessionId }`) y `revokeAllUserSessions` (`DELETE /sesiones/usuario/:userId`). Las lecturas proveen `Sessions` y las escrituras lo invalidan (también si fallan, ej. 404 de una sesión que ya se cerró en otro lado: la lista se vuelve a pedir); las lecturas usan `refetchOnMountOrArgChange` porque las sesiones cambian fuera de la app. El front ya no usa `/api/peliculas` ni el campo `available`.
- Bajas (DF27): `deleteTitle` (DELETE `/:id`, baja lógica), `deleteTitlePermanently` (DELETE `/:id?permanente=true`, física) y `restoreTitle` (PATCH `/:id/restaurar`). Invalidan `Titles` (y `TmdbSearch`, por el `localId`): se vuelven a pedir el panel, el catálogo, la búsqueda y el detalle. `useTitleFilters("admin")` lee `?estado=` y `?search=`; `useTitleFilters("catalog")` los ignora siempre.
- Edición de títulos (F3): `TitleForm` (RHF + Zod, `schemas/title.schema.ts`) edita tipo, título, original, fecha, duración, puntaje TMDB, géneros (chips, hasta 10), dirección / creadores (separados por coma), sinopsis y destacado (**sin** campos de URL de póster ni de fondo desde F7). `toTitlePayload` arma el PUT completo: omite lo vacío y reenvía tal cual lo que el formulario no toca, porque el PUT es reemplazo completo y borraría lo que no venga: el elenco con sus fotos (`profileUrl`), las temporadas, las plataformas, `posterUrl`, `backdropUrl`, `originalLanguage`, `originCountries`, `networks`, `tmdbId` y `source` (si el tipo pasa a película, las temporadas van vacías).
- Imágenes de los títulos manuales (F7, DF39): arriba del formulario, la sección **Imágenes** (`TitleImages`, fuera del `<form>`). Título **nuevo**: nota "Guardá el título para poder subir imágenes". Título **de TMDB** (`source: "tmdb"`): nota "Las imágenes vienen de TMDB y se actualizan con el resync." y ningún botón. Título **manual ya guardado**: dos `TitleImageUploader` (`kind` `"poster"` 2:3 o `"backdrop"` 16:9) con vista previa en su proporción (placeholder "Sin póster" / "Sin fondo"), "Subir póster" / "Cambiar póster" (lo mismo para el fondo) y "Quitar" con un `ConfirmDialog` rojo. Antes de subir valida en el navegador tipo (JPG, PNG o WEBP) y **5 MB** (`lib/image-upload.ts`, compartido con el avatar), con toasts en castellano; **no recorta en el navegador** (lo hace el backend con sharp) y manda el archivo como multipart (campo `imagen`) con las mutations `uploadTitleImage` y `deleteTitleImage` (`store/api.ts`, `kind` arma la ruta), que invalidan `Titles`, `Lists` y `Ratings` (catálogo, home, destacados, detalle, listas y reseñas se actualizan solos). Las URLs que muestra salen de `useGetTitleByIdQuery`, no de la fila de la tabla. **El guardado con PUT no vacía las imágenes**: `TitleManager.handleSave` vuelve a pedir el título (`useLazyGetTitleByIdQuery`, sin caché) justo antes de armar el body y `toTitlePayload` reenvía su `posterUrl` y `backdropUrl` tal cual. Dónde se ven: `Poster` (card, detalle, temporada, listas y "Mi actividad") y el backdrop del detalle usan `posterUrl` / `backdropUrl` sin importar el origen; sin póster cae al placeholder de siempre y sin backdrop el detalle no muestra fondo.
- Errores de RTK Query: `axiosBaseQuery` guarda `{ status, message }` (`ApiError` en `lib/api.ts`). `getErrorMessage` devuelve el mensaje del backend (ej.: 403 "No tenés permisos para realizar esta acción") y `getErrorStatus` el código, que usa el detalle para el 404.
- Diálogos (F8d): `components/Modal.tsx` (sobre el `<dialog>` nativo con `showModal()`: fondo oscuro, caja centrada, cierra con Escape, click afuera o Cancelar; sin librerías) y `components/ConfirmDialog.tsx` (pregunta + resumen + "Sí, …" / "Cancelar"). Todas las confirmaciones usan `ConfirmDialog` (baja de título, baja / eliminar usuario, cambiar rol) y el `TitleForm` de crear / editar se abre dentro de un `Modal`. `ConfirmDialog` tiene tres estilos de botón: normal, `warning` (ámbar, acciones que se pueden deshacer) y `danger` (rojo, definitivas). F6: el título usa `useId` (puede haber un modal arriba de otro, como la confirmación sobre el panel de sesiones), el Escape solo cierra el modal de arriba y, al cerrarse, el foco vuelve al botón que lo abrió.
- Bajas de títulos (F3): `components/TitleDeleteDialog.tsx`, dos modales distintos sobre `ConfirmDialog`, ambos con Cancelar y Confirmar y el resumen (título, tipo, año, origen y, en la física, la fecha de baja). **Baja lógica** (ámbar): "El título se ocultará del catálogo público. Podés restaurarlo desde Inactivas." → "Sí, dar de baja". **Baja física** (rojo): "Se eliminará definitivamente. Esta acción no se puede deshacer." → "Sí, eliminar definitivamente". Éxito y error de las tres acciones se muestran en mensajes `role="status"` / `role="alert"` arriba de la tabla.
- Formularios: React Hook Form + `zodResolver`, `noValidate`, errores por campo (`aria-invalid`) y `setError("root.server")` para errores del back (ej.: "El email o la contraseña no son correctos"). Edición con `values` (no `defaultValues`).
- Mensajes de login y registro (F1, `schemas/auth.schema.ts`): un campo **vacío** dice "… es obligatorio" ("El email es obligatorio", "La contraseña es obligatoria", "El nombre de usuario es obligatorio", "El nombre es obligatorio", "El apellido es obligatorio"; la confirmación, "Repetí la contraseña"); con texto inválido, el motivo ("El email no tiene un formato válido", "al menos N caracteres", etc.).
- Schemas del front espejan los del back (mismas reglas y mensajes).
- Filtros del listado sincronizados con la URL (`useSearchParams`): así se pueden compartir y sobreviven al F5.
- Logout (F1): `signOut()` y después `window.location.replace("/")`, al inicio (consigna 4.4). La recarga completa reinicia `useSession` y la caché de RTK Query. Lo mismo en el "Cerrar sesión" de `/completar-perfil`.
- Tailwind v4 con `@theme` (colores de marca propios). Responsive mobile-first. Estados de carga, vacío y error en cada pantalla.

### 6.3 `vite.config.ts`

```ts
server: { proxy: { "/api": "http://localhost:3000" } }
```

## 7. Variables de entorno

### `backend/.env.example` (se commitea, sin valores reales)

```bash
PORT=3000
NODE_ENV=development
MONGODB_URI=
# Generar con: node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
BETTER_AUTH_SECRET=
# URL publica del FRONT. Local: http://localhost:5173
BETTER_AUTH_URL=http://localhost:5173
# OAuth App de GitHub (una para local y otra para produccion)
GITHUB_CLIENT_ID=
GITHUB_CLIENT_SECRET=
# Opcional: Google OAuth (si estan vacias, el login con Google se desactiva)
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
# TMDB: "API Read Access Token" (v4). Solo backend (búsqueda, alta bajo demanda e import); nunca se loguea
TMDB_TOKEN=
# Solo para npm run seed (usuarios de prueba)
SEED_ADMIN_EMAIL=
SEED_ADMIN_PASSWORD=
SEED_USER_EMAIL=
SEED_USER_PASSWORD=
SEED_SUPERADMIN_EMAIL=
SEED_SUPERADMIN_PASSWORD=
# Cloudflare R2 (F7, DF38): foto de perfil. Si falta alguna, la subida responde 503 y el resto anda
R2_ACCOUNT_ID=
R2_ACCESS_KEY_ID=
R2_SECRET_ACCESS_KEY=
R2_BUCKET=
# URL publica del bucket (r2.dev o dominio propio), sin "/" al final
R2_PUBLIC_URL=
```

El frontend **no tiene `.env`**: no le hace falta ninguna variable.

## 8. Seed

`backend/scripts/seed.ts` (`npm run seed`):

1. Crea el superadmin (`superadmin`, Super Admin), el admin (`admin`, Admin Peliculas) y el usuario común (`usuario`, Usuario Prueba) con `auth.api.signUpEmail`. Si ya existen, **les actualiza** `username`, `firstName`, `lastName` y `name` (re-ejecutable).
2. Al superadmin y al admin les pone `role` directo en la colección `user` (y los reactiva si estaban dados de baja).
3. **Películas (F12b):** el seed trae 31 películas de ejemplo. Por cada una, si **no existe** una con ese título se inserta con `createdBy` = id del admin del seed; si ya existe, no se inserta de nuevo (re-ejecutable, sin duplicar). Las películas que cargaron los usuarios no se tocan. Antes decidía por "colección vacía"; ahora es por título, así se pueden sumar películas nuevas al seed sin vaciar nada.
4. **Pósters:** cada película del seed trae `posterUrl` (de `image.tmdb.org/t/p/w500/...`; solo algunas de Wikimedia). A las que ya existen, el seed les sincroniza el `posterUrl` buscándolas por **título** y solo si es distinto (`updateOne({ title, posterUrl: { $ne: posterUrl } }, { $set: { posterUrl } })`: no modifica nada más, ni `updatedAt`, en una segunda corrida). Las 31 tienen póster. El log final es `películas nuevas: N, pósters actualizados: M` (segunda corrida: 0 y 0).

5. **Títulos (F3):** si la colección de `Title` está **vacía**, inserta 5 títulos de ejemplo (`source: "tmdb"` con su `tmdbId` real, así el import de TMDB los actualiza en vez de duplicarlos): Breaking Bad y Dark (series, con temporadas), Oppenheimer, Parásitos y Relatos salvajes (películas); dos destacados. Si ya hay títulos, no toca nada.
6. **Calificaciones (F4):** si la colección `ratings` está **vacía**, crea 8 de ejemplo sobre los 5 títulos activos mejor puntuados: del admin (5 estrellas con me gusta y reseña, 4 con reseña con spoilers, una en Para ver) y del usuario (4,5 y 3 con reseña, una en Para ver, una vista con me gusta sin puntaje) y, si hay una serie con temporada 1, una calificación de esa temporada. Si hay menos de 5 títulos activos, no agrega nada.
7. **Listas (F5):** si la colección `lists` está **vacía**, crea 3 sobre títulos activos: "Imperdibles de todos los tiempos" (admin, pública, las 5 películas mejor puntuadas, la primera con nota), "Para ver este finde" (usuario, **privada**, las 3 siguientes) y "Series para maratonear" (usuario, pública, las 4 series mejor puntuadas; solo si hay series). Con menos de 6 películas activas, no agrega nada.

Flujo: se prueba todo contra la base de **dev**. Cuando el deploy está listo, se corre **una vez contra la de producción** para que los usuarios de prueba existan de verdad en Render:

```bash
cd ~/source/"Repos VS code"/"TP2 - Peliculas - MYDW"/tp2-peliculas/backend
MONGODB_URI="<uri de prod>" npm run seed   # la URI se pega en la terminal, nunca en un archivo versionado
```

## 9. Deploy en Render

| Servicio | Config |
|---|---|
| Backend (Web Service) | Root `backend` · Build `npm install --include=dev && npm run build` · Start `npm start` · Env: `NODE_ENV=production`, `NODE_VERSION=22`, `MONGODB_URI`, `BETTER_AUTH_SECRET` (**nuevo**, distinto al de local), `BETTER_AUTH_URL=https://<front>.onrender.com`, `GITHUB_*` de la OAuth App **de producción**, `GOOGLE_*` |
| Frontend (Static Site) | Root `frontend` · Build `npm install && npm run build` · Publish `dist` · Env: `NODE_VERSION=22` · Rewrites **en este orden**: `/api/*` → `https://<back>.onrender.com/api/*` (Rewrite) y `/*` → `/index.html` (Rewrite) |
| Atlas | Network Access `0.0.0.0/0` |
| GitHub OAuth | 2 apps. Callback local `http://localhost:5173/api/auth/callback/github`, prod `https://<front>.onrender.com/api/auth/callback/github` |
| Google OAuth | 1 cliente web con los 2 redirect URIs (`/api/auth/callback/google` en local y prod). Pantalla de consentimiento **publicada** ("Publish app" → In production) con scopes básicos (openid, email, profile), **sin logo** (subir logo dispara la verificación de Google). Respaldo: modo Testing + Gmail del profe como test user |
| Keep-alive (opcional, después del deploy) | Ping externo (ej. UptimeRobot) a `https://<back>.onrender.com/health` cada 10 min para que el plan free no se duerma |
