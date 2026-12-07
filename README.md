<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="frontend/public/brand/logo-cinebox-dark-bg.png" />
    <img src="frontend/public/brand/logo-cinebox-light-bg.png" alt="CineBox" width="360" />
  </picture>
</p>

# CineBox

Antes Cinema 24 (TP2).

**CineBox** es una aplicación web full stack para descubrir, calificar y organizar películas y series. Cualquier persona puede explorar el catálogo sin cuenta; quien se registra tiene su perfil y, a medida que avance el proyecto, va a poder marcar lo que vio, calificar y reseñar, armar listas y recibir recomendaciones. El catálogo lo administran los administradores.

Trabajo Práctico Final de **Metodologías y Desarrollos Web** (UAI, 2026).

> **Estado:** borrador del TP Final (F5 en curso de [`docs/PLAN_FINAL.md`](docs/PLAN_FINAL.md)). Hoy la app tiene el catálogo de títulos (películas y series de TMDB) y las calificaciones y reseñas; y las listas (públicas y privadas, con su moderación). Este README se completa en F13.

| | URL |
|---|---|
| Frontend | <https://tp2-peliculas.onrender.com> |
| API | <https://tp2-peliculas-api.onrender.com/api> |
| Documentación de la API (Swagger) | <https://tp2-peliculas.onrender.com/api/docs> |
| Repositorio | <https://github.com/I-Carignano/CineBox> |

> **Aviso:** Render usa el plan gratuito. Si nadie usó la app en los últimos ~15 minutos, el backend está dormido y **la primera carga puede tardar ~50 segundos**.

## 1. Integrante y modelos

Trabajo **individual** (aprobado por el docente con la condición de cubrir tres modelos).

| Integrante | Modelos a cargo |
|---|---|
| **Ignacio Carignano** | Títulos, Calificaciones y Listas (backend y frontend de los tres) |

Los usuarios, sesiones y cuentas de Better Auth no cuentan como modelos propios.

### 1.1 Títulos (`/api/titulos`)

Modelo **`Title`** (F3): películas y series del catálogo, cargadas a mano por el admin (`source: manual`) o traídas de TMDB (`source: tmdb`) por el import de populares, la búsqueda bajo demanda o el carrusel del inicio.

| Campo | Tipo | Reglas |
|---|---|---|
| `type` | texto (enum) | obligatorio: `movie` o `series` |
| `title` | texto | obligatorio, hasta 200 caracteres |
| `originalTitle` | texto | opcional, hasta 200 caracteres |
| `overview` | texto | opcional (sinopsis), hasta 5000 caracteres |
| `releaseDate` | fecha | opcional, `AAAA-MM-DD` |
| `runtimeMinutes` | número | opcional, entero de 1 a 1000 (series: duración promedio del episodio) |
| `genres` | lista de texto (enum) | hasta 10: `accion`, `animacion`, `aventura`, `belico`, `ciencia_ficcion`, `comedia`, `crimen`, `documental`, `drama`, `familia`, `fantasia`, `historia`, `infantil`, `misterio`, `musica`, `reality`, `romance`, `suspenso`, `terror`, `western` |
| `directors` | lista de texto | hasta 20 |
| `cast` | lista de `{ name, character, profileUrl }` | hasta 20; `profileUrl` = foto de TMDB o vacío (`null`) |
| `posterUrl` / `backdropUrl` | texto (URL) | opcionales |
| `tmdbId` | número o vacío | id de TMDB; vacío (`null`) en las altas manuales. Único por `type` cuando existe |
| `tmdbRating` | número | opcional, de 0 a 10 (informativo) |
| `popularity` | número | popularidad de TMDB, para "Populares"; la pone el import y no se edita |
| `seasons` | lista de `{ number, name, episodeCount, airDate }` | solo para series |
| `providersAR` | lista de `{ name, logoUrl }` | dónde verlo en Argentina |
| `originalLanguage` | texto | opcional, código ISO del idioma original (ej.: `en`) |
| `originCountries` | lista de texto | países de origen en español (ej.: `Estados Unidos`), hasta 20 |
| `networks` | lista de texto | series: cadenas o plataformas que la emiten (ej.: `HBO`); películas: vacía |
| `source` | texto (enum) | `tmdb` o `manual`; por defecto `manual` |
| `featured` | booleano | destacado (respaldo del carrusel del inicio); por defecto `false` |
| `createdBy` | texto (id de usuario) | lo pone el servidor: quién lo cargó |
| `active` / `deletedAt` | booleano / fecha o vacío | baja lógica, igual que en películas |
| `createdAt` / `updatedAt` | fecha | automáticos |

**Películas del TP2 (`Movie`, ya sin endpoints).** El modelo del TP2 quedó solo para `npm run migrate:titulos` (copia sus películas a `Title`) y para el seed: el recurso `/api/peliculas` se sacó en el cierre (DF65) y todo pasa por `/api/titulos`. Sus campos:

| Campo | Tipo | Reglas |
|---|---|---|
| `title` | texto | obligatorio, hasta 150 caracteres |
| `director` | texto | obligatorio, hasta 100 caracteres |
| `genre` | texto (enum) | obligatorio: `accion`, `aventura`, `animacion`, `ciencia_ficcion`, `comedia`, `documental`, `drama`, `fantasia`, `romance`, `suspenso`, `terror` |
| `durationMinutes` | número | entero, de 1 a 600 |
| `releaseDate` | fecha | `AAAA-MM-DD`, no más de 5 años a futuro |
| `rating` | número | de 0 a 10, con un solo decimal |
| `available` | booleano | por defecto `true` |
| `synopsis` | texto | opcional, hasta 1000 caracteres |
| `posterUrl` | texto (URL) | opcional |
| `createdBy` | texto (id de usuario) | lo pone el servidor: quién la cargó (no da permisos) |
| `active` | booleano | por defecto `true`; `false` = dada de baja (baja lógica) |
| `deletedAt` | fecha o vacío | fecha de la baja lógica |
| `createdAt` / `updatedAt` | fecha | automáticos |

### 1.2 Calificaciones (`/api/calificaciones`, F4)

Lo que cada usuario hace con un título. Una por usuario, título y temporada.

| Campo | Tipo | Reglas |
|---|---|---|
| `userId` | texto | lo pone el servidor (quien califica) |
| `titleId` | referencia a Título | obligatorio; el título tiene que estar activo |
| `season` | número o vacío | vacío = la película o serie completa; un número = esa temporada (solo series, y tiene que existir) |
| `score` | número | opcional, de 0,5 a 5 en pasos de 0,5; puntuar marca "La vi" |
| `watched` / `liked` / `watchlist` | booleanos | "La vi", "Me gusta" y "Para ver"; por defecto `false` |
| `review` | texto | opcional, hasta 2.000 caracteres |
| `hasSpoilers` | booleano | por defecto `false` |
| `watchedAt` | fecha o vacío | cuándo la vio; hoy por defecto al marcar "La vi"; no puede ser futura |
| `active` / `deletedAt` | booleano / fecha o vacío | baja lógica = el admin oculta la calificación (moderación) |
| `createdAt` / `updatedAt` | fecha | automáticos |

Cada usuario crea, edita y borra solo las suyas; el admin crea las suyas y modifica y modera todas. Si un título se borra para siempre, se borran también sus calificaciones.

### 1.3 Listas (`/api/listas`, F5)

Listas de títulos que arma cada usuario ("Clásicos de terror", "Para ver este finde"), públicas o privadas.

| Campo | Tipo | Reglas |
|---|---|---|
| `ownerId` | texto | lo pone el servidor (quien la crea) |
| `name` | texto | obligatorio, de 1 a 80 caracteres |
| `description` | texto | opcional, hasta 500 caracteres |
| `isPublic` | booleano | por defecto `true`; una privada solo la ven su dueño y el admin |
| `items` | lista de `{ titleId, note, addedAt }` | hasta 500; el orden es el de la lista; un título no se repite; `note` opcional, hasta 280 caracteres; `addedAt` lo pone el servidor |
| `active` / `deletedAt` | booleano / fecha o vacío | baja lógica = el admin oculta la lista (moderación) |
| `createdAt` / `updatedAt` | fecha | automáticos |

Cada usuario crea, edita y borra solo las suyas. En la app, los títulos se eligen con un **selector de pósters** (pantalla completa, con búsqueda por título o título original, los filtros de Descubrir y varios títulos de una vez) desde "+ Agregar títulos". El admin modera solo las **públicas** ajenas (las oculta, las restaura o las borra para siempre) y no edita ninguna: lo privado es del usuario (DF35), así que las privadas ajenas no las ve ni las modera. Los títulos dados de baja no se muestran en las listas (vuelven si se restauran); si un título se borra para siempre, sale de todas las listas.

Los tres modelos tienen **baja lógica** (`active` + `deletedAt`: se oculta de lo público y se puede restaurar) y **baja física** (eliminación definitiva).

## 2. Stack y arquitectura

| Capa | Tecnología |
|---|---|
| Backend | Node 22, Express 5, TypeScript, Mongoose 9, Zod 4; Cloudflare R2 con `@aws-sdk/client-s3`, multer y sharp (fotos de perfil, póster y backdrop de títulos manuales) |
| Autenticación | Better Auth 1.7: email y contraseña, GitHub y Google; plugins `admin` y `username` |
| Base de datos | MongoDB Atlas |
| Frontend | React 19, Vite 8, TypeScript, React Router 7, React Hook Form + Zod 4, Redux Toolkit (RTK Query) + axios, Tailwind CSS 4 |
| Deploy | Render: backend como Web Service y frontend como Static Site |

**Monorepo** con dos carpetas: `backend/` (API REST) y `frontend/` (SPA).

```
Navegador ──▶ Frontend (Static Site) ──rewrite /api/*──▶ API Express ──▶ MongoDB Atlas
              React + RTK Query                          Better Auth (usuarios y sesiones)
```

El frontend llama siempre a `/api` en su mismo dominio: en local lo redirige el proxy de Vite y en producción, el rewrite de Render. Por eso no hace falta CORS y la cookie de sesión es del mismo origen. Más adelante se suman TMDB (catálogo, F3), Cloudflare R2 (imágenes, F7) y un asistente con Groq (F8), siempre desde el backend.

**Capas del backend**, como en el repositorio de la materia:

```
routes ─▶ middlewares ─▶ controllers ─▶ services ─▶ models (Mongoose) ─▶ MongoDB
          authMiddleware (401)          lógica de    esquemas y
          requireRole (403)             negocio      validación
          validateBody / validateQuery (Zod, 400)
```

- **routes:** asocian método y ruta con sus middlewares y su controller.
- **middlewares:** sesión (`authMiddleware`), rol (`requireRole`) y validación con Zod. Los errores responden con un formato único: `{ success: false, error: { message, details? } }`.
- **controllers:** capa HTTP; leen la request, llaman al service y responden con el código que corresponde (201, 204, 400, 401, 403, 404).
- **services:** filtros, paginación y acceso a la base, sin saber nada de HTTP.
- **models:** esquemas de Mongoose.

## 3. Ejecución local

### Requisitos previos

- **Node.js 22** y npm.
- Una base **MongoDB** (por ejemplo, un cluster gratuito de MongoDB Atlas).
- Una **OAuth App de GitHub** para el login con GitHub. Google es opcional.
- **Git Bash** u otra terminal compatible con bash (los comandos están escritos para Git Bash en Windows).

### Instalación y ejecución

Se usan **dos terminales**, una para cada carpeta.

```bash
# Terminal 1: backend
cd backend
cp .env.example .env      # completar los valores (ver la tabla de abajo)
npm install
npm run seed              # usuarios de prueba, películas, títulos, calificaciones y listas de ejemplo; se puede repetir sin duplicar
npm run dev               # API en http://localhost:3000

# Terminal 2: frontend
cd frontend
npm install
npm run dev               # app en http://localhost:5173
```

Abrir <http://localhost:5173>. Otros comandos: `npm run build` (backend y frontend), `npm start` (backend compilado) y `npm run lint` (frontend).

**Migración a títulos (F3, una sola vez por base):** `npm run migrate:titulos` (en `backend/`) copia cada película de la colección `movies` del TP2 a la colección de títulos (`type: movie`, `source: manual`, con el mismo id). Se puede repetir: las que ya están se saltean. No borra las películas. Para producción: `MONGODB_URI="<uri de prod>" npm run migrate:titulos` (la URI solo en la terminal).

**Import de TMDB (F3):** `npm run import:tmdb` (en `backend/`, necesita `TMDB_TOKEN`) trae las películas y series más populares de TMDB (por defecto 2000 y 500), con los datos en español latino (`es-MX`; TMDB casi no tiene traducciones `es-AR` y cae a las de España): `npm run import:tmdb -- --movies=40 --series=20` para una prueba chica (unos 5 segundos). Se puede repetir: actualiza los datos de TMDB sin tocar destacado, baja ni quién lo cargó, y no toca los títulos cargados a mano. Un título que falla se loguea y no corta el resto. Para producción: `MONGODB_URI="<uri de prod>" npm run import:tmdb`.

**Resincronizar con TMDB:** `npm run resync:tmdb` vuelve a traer de TMDB todos los títulos que vinieron de ahí y los actualiza con el mismo upsert del import (respeta destacado, baja y quién lo cargó; no toca los cargados a mano). Sirve para completar campos nuevos (fotos del reparto, idioma, países, cadenas, popularidad: sin ella, "Populares" del inicio ordena por puntaje) y refrescar puntajes, temporadas y plataformas. `-- --limit=20` para probar con pocos y `-- --type=series` (o `movie`) para uno solo de los tipos. De a 4 títulos a la vez, con progreso cada 25 y resumen al final; si TMDB ya no tiene un título, lo informa y lo deja como estaba. Medido contra `peliculas-dev`: unos 0,1 s por título (20 películas en 2,2 s), así que los ~2.500 de producción llevan unos 5 minutos. Para producción: `MONGODB_URI="<uri de prod>" npm run resync:tmdb`.

**Limpiar `dismissed` (una sola vez, DF53):** `npm run limpiar:dismissed` (en `backend/`) saca el campo `dismissed` de las calificaciones, que ya no existe, y borra las que quedan sin ninguna marca (sin La vi, Para ver, Me gusta, puntaje ni reseña). Imprime la base, cuántas tocó y cuántas borró; correrlo de nuevo no cambia nada. Usa `MONGODB_URI`: para producción, después del deploy, `MONGODB_URI="<uri de prod>" npm run limpiar:dismissed`.

**Datos de demostración (`npm run seed:demo`, DF66):** suma 6 listas públicas temáticas (6 a 10 títulos) y 15 reseñas con puntaje a una base que ya tiene los usuarios de prueba y los títulos importados. No crea usuarios ni toca contraseñas: busca a los 3 por email (`SEED_ADMIN_EMAIL`, `SEED_USER_EMAIL` y `SEED_SUPERADMIN_EMAIL`) y saltea los títulos que no estén en esa base. Se puede repetir: no duplica una lista con el mismo nombre del mismo dueño ni pisa una calificación que ya exista. Imprime el nombre de la base y espera 5 segundos antes de escribir (Ctrl+C si no era esa). `npm run seed:demo -- --dry-run` solo muestra qué haría. Para producción, primero en seco: `MONGODB_URI="<uri de prod>" npm run seed:demo -- --dry-run` (la URI solo en la terminal) y, si la base y la lista son las esperadas, el mismo comando sin `--dry-run`.

**Vincular las películas migradas con TMDB (F3):** `npm run link:tmdb -- --dry-run` muestra qué haría y `npm run link:tmdb` lo aplica. Busca en TMDB cada título cargado a mano sin `tmdbId` (las películas del TP2) por título y año; si hay un match claro, le pone el `tmdbId` y lo completa con los datos de TMDB, conservando su id, destacado, baja y quién lo cargó. Si ese título de TMDB ya está en el catálogo, no toca nada y lo informa como conflicto (se resuelve a mano). Termina con `vinculados / sin match / conflictos` y se puede repetir. Orden en una base nueva: `seed` → `migrate:titulos` → `link:tmdb` → `import:tmdb`, así las películas migradas se vinculan antes de que el import las traiga de nuevo.

### Variables de entorno

Van en `backend/.env`, a partir de `backend/.env.example`. El archivo `.env` **nunca** se versiona. El frontend no usa variables de entorno.

| Variable | Para qué | Dónde se obtiene |
|---|---|---|
| `PORT` | Puerto del backend | Local: `3000`. En Render lo asigna la plataforma |
| `NODE_ENV` | Modo de ejecución; Better Auth lo lee (en `production` activa el límite de pedidos y exige un secret propio) | `development` en local y `production` en Render |
| `MONGODB_URI` | Conexión a la base, con el nombre de la base | MongoDB Atlas → *Connect* → *Drivers* |
| `BETTER_AUTH_SECRET` | Firma de las sesiones | Generarlo con `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`; uno distinto por entorno |
| `BETTER_AUTH_URL` | URL pública del **frontend** (base de las cookies y de los callbacks de OAuth) | Local: `http://localhost:5173`. En producción, la URL del Static Site |
| `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` | Login con GitHub | GitHub → *Settings* → *Developer settings* → *OAuth Apps*. Callback: `<BETTER_AUTH_URL>/api/auth/callback/github` |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Login con Google (opcional: si faltan, el botón no aparece) | Google Cloud Console → *APIs y servicios* → *Credenciales* → ID de cliente OAuth. Callback: `<BETTER_AUTH_URL>/api/auth/callback/google` |
| `TMDB_TOKEN` | Token de lectura de la API de TMDB (solo backend, nunca se loguea): búsqueda, alta bajo demanda e import | themoviedb.org → *Settings* → *API* → *API Read Access Token* |
| `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` | Usuario admin que crea `npm run seed` | Los elegís vos |
| `SEED_USER_EMAIL` / `SEED_USER_PASSWORD` | Usuario común que crea el seed | Los elegís vos |
| `SEED_SUPERADMIN_EMAIL` / `SEED_SUPERADMIN_PASSWORD` | Superadmin que crea el seed | Los elegís vos |
| `R2_ACCOUNT_ID` | Cuenta de Cloudflare (arma el endpoint `https://<id>.r2.cloudflarestorage.com`) | Cloudflare → *R2* → *Overview*: "Account ID" |
| `R2_ACCESS_KEY_ID` / `R2_SECRET_ACCESS_KEY` | Claves del token de R2 (solo backend, nunca se loguean) | Cloudflare → *R2* → *Manage R2 API Tokens* → *Create API token* (ver abajo) |
| `R2_BUCKET` | Bucket donde se guardan las fotos | El nombre del bucket que creaste |
| `R2_PUBLIC_URL` | URL pública del bucket, sin `/` al final: es la que se guarda en la base | Bucket → *Settings* → *Public access* → *R2.dev subdomain* (o un dominio propio) |
| `GROQ_API_KEY` | Asistente (solo backend, nunca se loguea). Si falta, `/api/agente/chat` responde 503 y el resto anda | console.groq.com → *API Keys* |
| `GROQ_MODEL` | Modelo del asistente. Vacío: `openai/gpt-oss-20b` | console.groq.com → *Models* (tiene que admitir *tool use*) |
| `GROQ_FALLBACK_MODEL` | Modelo de respaldo (opcional, DF64): si el principal da 429 (límite por minuto o por día), el mismo pedido va una vez a este, que tiene su propio cupo. Vacío: sin respaldo (se espera el `retry-after`). Sugerido: `openai/gpt-oss-120b` | console.groq.com → *Models* (con *tool use*; tiene que estar habilitado en la cuenta) |

**Cómo configurar Cloudflare R2** (fotos de perfil, F7). Sin estas variables la app anda igual, pero subir una foto responde 503.

1. Cloudflare → *R2 Object Storage* → *Create bucket* (por ejemplo, `cinebox-imagenes`). Ese nombre va en `R2_BUCKET`.
2. En el bucket → *Settings* → *Public access* → habilitar el *R2.dev subdomain*. La URL que muestra (`https://pub-….r2.dev`) va en `R2_PUBLIC_URL`.
3. *R2* → *Manage R2 API Tokens* → *Create API token*: permiso **Object Read & Write**, aplicado **solo a ese bucket**. Copiar *Access Key ID* y *Secret Access Key* (el secret se ve una sola vez) a `R2_ACCESS_KEY_ID` y `R2_SECRET_ACCESS_KEY`.
4. El *Account ID* (en la página de R2) va en `R2_ACCOUNT_ID`.
5. Las mismas 5 variables se cargan en Render (Web Service del backend → *Environment*). Al arrancar, si falta alguna, el log dice cuál (solo el nombre).

## 4. Usuarios de prueba (producción)

Creados con el seed. Se ingresa en <https://tp2-peliculas.onrender.com/login>.

| Rol | Email |
|---|---|
| admin | admin@peliculas.com |
| user | user@peliculas.com |
| superadmin | superadmin@peliculas.com |

Las contraseñas se envían por correo al docente.

También se puede entrar con **GitHub** o **Google**. Quien entra así queda como `user` y la primera vez elige su nombre de usuario.

## 5. Roles y permisos

Todo usuario nuevo recibe el rol `user`. Los roles `admin` y `superadmin` los asigna el seed o un superadmin; un admin puede ascender un `user` a `admin`.

| | `user` | `admin` | `superadmin` |
|---|---|---|---|
| Ver el catálogo y el detalle | Sí (también sin sesión) | Sí | Sí |
| Crear, editar, destacar y borrar títulos (y películas) | **No (403)** | Sí, todos | Sí, todos |
| Calificar títulos (la vi, me gusta, puntaje, para ver, reseña) | Sí, las propias (editar y borrar solo las suyas) | Sí | Sí |
| Editar, ocultar, restaurar o borrar calificaciones de otros | **No (403)** | Sí, todas | Sí, todas |
| Armar listas (públicas o privadas) | Sí, las propias (editar y borrar solo las suyas) | Sí | Sí |
| Ver una lista privada ajena | **No (404**, para no revelar que existe) | **No (404)**; en la moderación solo nombre, dueño y cantidad | **No (404)**; ídem |
| Editar listas **públicas** de otros (nombre, títulos, orden) | **No** (403) | Sí | Sí |
| Editar listas **privadas** de otros | **No** (404) | **No (403)**: lo privado es del usuario | **No (403)** |
| Ocultar y restaurar listas **públicas** de otros | **No (403)** | Sí (moderación) | Sí |
| Eliminar definitivamente listas públicas de otros | **No (403)** | Sí | Sí |
| Moderar listas **privadas** de otros | **No (404)** | **No (403)**: lo privado es del usuario | **No (403)** |
| Panel de administración (`/admin`) | No (vuelve al perfil con "No tenés permisos") | Sí | Sí |
| Ver usuarios (`/admin/usuarios`) | No | Sí, sin los superadmin | Sí, todos |
| Dar de baja, reactivar y eliminar usuarios | No | Solo usuarios `user` | Todos, menos él mismo |
| Cambiar roles | No | Solo `user` → `admin` | Todos, menos él mismo |
| Ver y cerrar sus propias sesiones | Sí | Sí | Sí |
| Ver y cerrar sesiones de otros usuarios | No (403) | Solo de usuarios `user` | Todas |

Los permisos se aplican **en el backend** (`requireRole`, el control de acceso del plugin `admin` en `backend/src/lib/permissions.ts` y el hook `backend/src/lib/user-management-guard.ts`); el frontend solo oculta lo que el rol no puede usar.

**Acuerdos con el docente:** trabajo individual con tres modelos; catálogo solo del admin, y cada `user` escribe solo sus calificaciones y listas (F4 y F5); corte de metodología en F0 (sección 9).

## 6. Endpoints actuales

Base: `/api`. Respuestas de error con el formato `{ success: false, error: { message, details? } }`. La documentación interactiva completa (Swagger 2.0) está en `/api/docs`: ver [Documentación de la API](#documentación-de-la-api-swagger).

| Método | Ruta | Rol | Respuestas |
|---|---|---|---|
| GET | `/api/titulos` | Público | 200 `{ data, meta }` con los títulos **activos**, paginación (`page`, `limit` de 1 a 60) y filtros por tipo, género, años, plataforma y texto, con orden; 400 si la query es inválida |
| GET | `/api/titulos/filtros` | Público | 200 `{ genres, years, providers }`: los géneros (por tipo, con su cantidad), el rango de años y las plataformas que hay para elegir en Descubrir |
| GET | `/api/titulos/:id` | Público | 200; 400 id mal formado; 404 no existe o está dado de baja (el admin sí lo ve) |
| GET | `/api/inicio/estrenos` | Público | 200 `{ data, meta }`: los estrenos más populares de los últimos 90 días, intercalando películas y series (`type`: `all`, `movie` o `series`; `limit` 1–10, 6 por defecto), con caché de 1 hora; lo que no está en el catálogo se importa. Si TMDB falla, las destacadas con `meta.source: "featured"`. 400 |
| GET | `/api/inicio/tmdb-tendencias` | Público | 200 `{ data, meta }`: tendencias de TMDB de hoy o de la semana (`window`: `day` o `week`; `type`: `all`, `movie` o `series`; `limit` 1–20), con caché de 1 hora; lo que no está en el catálogo se importa. Si TMDB falla, las destacadas con `meta.source: "featured"`. 400 |
| GET | `/api/inicio/recomendados` | Logueado | 200 `{ data, basedOn }`: títulos de los géneros que calificaste alto y todavía no viste. `type` y `limit` (1–20) opcionales; 400; 401 |
| GET | `/api/inicio/tendencias` | Público | 200 `{ data, meta }`: lo más puntuado en CineBox en los últimos 7 días; si no alcanza, se completa con los mejor puntuados. 400 |
| GET | `/api/inicio/populares` | Público | 200 `{ data }`: por popularidad de TMDB guardada en la base (películas y series intercaladas). 400 |
| GET | `/api/deslizar` | Logueado | 200 `{ data, meta }`: próximo lote del Modo deslizar, sobre todo estrenos y sin lo que ya marcaste o tenés en una lista (`type`: `all`, `movie` o `series`; `limit` 1–20; `exclude`: ids de títulos separados por coma, hasta 200, para que no vuelvan). Cada marca se guarda con el `PUT` de calificaciones; 400; 401 |
| GET | `/api/que-veo-hoy` | Público (sesión opcional) | 200 `{ data: { main, alternatives }, meta }`: un título para ver hoy y hasta 3 alternativas según `type` (`movie`, `series`), `mood` (`reir`, `emocionarme`, `accion`, `intriga`, `otro_mundo`) y `time` (`corto`, `normal`, `largo`), con `exclude` opcional; con sesión, sin lo que ya viste y según tus gustos; 400 |
| POST | `/api/titulos` | admin, superadmin | 201 (`createdBy` = el admin); 400 validación o `tmdbId` repetido; 401 sin sesión; 403 `user` |
| PUT | `/api/titulos/:id` | admin, superadmin | 200 (reemplazo completo); 400; 401; 403; 404 |
| PATCH | `/api/titulos/:id` | admin, superadmin | 200 (parcial; `{ "featured": true }` destaca); 400; 401; 403; 404 |
| DELETE | `/api/titulos/:id` | admin, superadmin | **Baja lógica:** 200 con el título inactivo; 400; 401; 403; 404 |
| DELETE | `/api/titulos/:id?permanente=true` | admin, superadmin | **Baja física:** 204; 400; 401; 403; 404 |
| PATCH | `/api/titulos/:id/restaurar` | admin, superadmin | 200 con el título activo de nuevo; 400; 401; 403; 404 |
| PUT | `/api/titulos/:id/poster` | admin, superadmin | 200 con el título: sube el póster a Cloudflare R2 (`multipart/form-data`, campo `imagen`, JPG / PNG / WEBP de hasta 5 MB; se recorta a 500 × 750 en WEBP) y guarda solo su URL en `posterUrl`; 400; 401; 403; 404; **409** si el título viene de TMDB; 503 sin R2 |
| PUT | `/api/titulos/:id/backdrop` | admin, superadmin | Igual, en `backdropUrl` y recortado a 1280 × 720; 400; 401; 403; 404; **409**; 503 |
| DELETE | `/api/titulos/:id/poster` | admin, superadmin | 204: quita el póster y lo borra de R2 si era nuestro; 400; 401; 403; 404; **409** si el título viene de TMDB |
| DELETE | `/api/titulos/:id/backdrop` | admin, superadmin | 204: quita el backdrop (igual que el póster); 400; 401; 403; 404; **409** |
| GET | `/api/titulos/tmdb/:type/:tmdbId` | Público | Devuelve el título local o lo trae de TMDB y lo guarda: 201 la primera vez, 200 si ya estaba; 400 `type` (`movie`/`series`) o id inválidos; 404 no existe en TMDB o está dado de baja (el admin sí lo ve) |
| GET | `/api/tmdb/buscar?q=&type=&page=` | Público | 200 `{ data, meta }` con películas y series de TMDB (`type`: `movie`, `series` o `all`); cada resultado trae `localId` si ya está en el catálogo; 400 sin `q` |
| POST | `/api/tmdb/importar` | admin, superadmin | 200 con el resumen (creados, actualizados, salteados, fallidos). Body `{ movies, series }`, hasta 200 de cada uno; 400; 401; 403 `user` |
| GET | `/api/calificaciones` | Público | 200 `{ data, meta }` con las **reseñas** activas (más recientes primero), con datos públicos del autor y del título; filtros `titleId`, `userId`, `season`; 400 query inválida |
| GET | `/api/calificaciones/mias` | Logueado | 200 `{ data, meta }` con las propias; filtros `watched`, `liked`, `watchlist`, `titleId` y `type` (`movie` o `series`); 401 sin sesión |
| GET | `/api/calificaciones/titulo/:titleId/resumen` | Público | 200 con promedio de la comunidad, cantidad de calificaciones, de "la vi", de "me gusta", de reseñas y distribución por estrellas; con sesión suma `mia`; `?season=N` para una temporada; 400; 404 título inexistente o dado de baja |
| POST | `/api/calificaciones` | Logueado | Crea la propia (201). Body: `titleId` y los datos (`season?`, `score?`, `watched?`, `liked?`, `watchlist?`, `review?`, ...); 400 validación (también `userId` en el body); 401; 404 título inexistente o dado de baja; **409 si ya calificaste ese título y temporada** (para cambiarla, `PUT` o `PATCH`) |
| PUT | `/api/calificaciones/titulo/:titleId` | Logueado | Crea (201) o actualiza (200) la propia; 400 validación (puntaje fuera de los pasos de 0,5, temporada en una película); 401; 404 título inexistente o dado de baja |
| GET | `/api/calificaciones/:id` | Público | 200; 400 id mal formado; 404 no existe u oculta (el dueño y el admin sí la ven) |
| PATCH | `/api/calificaciones/:id` | Dueño, admin, superadmin | 200 (con `titleId` y/o `season` mueve la calificación a otro título o temporada); 400; 401; **403 `user` sobre una ajena**; 404; **409** si el dueño ya tiene otra de ese título y temporada |
| DELETE | `/api/calificaciones/:id` | Dueño, admin, superadmin | Dueño: **baja física**, 204. Admin sobre una ajena: **baja lógica** (la oculta), 200; con `?permanente=true`, **baja física**, 204; 401; 403; 404 |
| PATCH | `/api/calificaciones/:id/restaurar` | admin, superadmin | 200 con la calificación visible de nuevo; 401; 403 `user`; 404 |
| GET | `/api/listas` | Público | 200 `{ data, meta }` con las listas **públicas** activas (última modificada primero), con el dueño, la cantidad de títulos y los primeros 4 pósters; filtros `ownerId` y `search` (por nombre). Sin `estado` es igual para todos los roles (admin incluido); un admin con `?estado=activas|inactivas|todas` ve también las privadas (moderación), pero las ajenas solo con nombre, dueño, cantidad y estado; 400 query inválida |
| GET | `/api/listas/mias` | Logueado | 200 `{ data, meta }` con las propias (públicas y privadas); con `?contiene=<titleId>` cada una trae `contains` (si ya tiene ese título); 401 |
| GET | `/api/listas/:id` | Público | 200 con los títulos (nombre, póster, tipo, estreno), sin los dados de baja; 400 id mal formado; **404** no existe, es privada y quien pide no es el dueño (admin incluido), u oculta y quien pide no es el dueño ni admin |
| POST | `/api/listas` | Logueado | 201 (con `items` opcionales); 400 validación (nombre, títulos repetidos, campo de más); 401; 404 título inexistente o dado de baja |
| PATCH | `/api/listas/:id` | Dueño, admin, superadmin (el admin, solo sobre una **pública** ajena) | 200 (`name`, `description`, `isPublic`; una lista oculta que pasa a privada sigue oculta); 400; 401; **403 `user` sobre una ajena, o admin sobre una privada ajena**; 404 (también una privada ajena para el admin) |
| POST | `/api/listas/:id/items` | Dueño, admin, superadmin (el admin, solo sobre una **pública** ajena) | 201 con la lista: agrega `{ titleId, note? }` al final; 400 validación o **el título ya está en la lista**; 401; 403 (`user` sobre una ajena; admin sobre una privada ajena); 404 lista o título inexistente o dado de baja |
| DELETE | `/api/listas/:id/items/:titleId` | Dueño, admin, superadmin (el admin, solo sobre una **pública** ajena) | 200 con la lista sin ese título; 400; 401; 403 (`user` sobre una ajena; admin sobre una privada ajena); 404 (también si el título no estaba) |
| PUT | `/api/listas/:id/items/orden` | Dueño, admin, superadmin (el admin, solo sobre una **pública** ajena) | 200 con la lista reordenada. Body `{ titleIds }`: los mismos títulos que se ven en la lista, en el orden nuevo; 400 si no coinciden; 401; 403; 404 |
| DELETE | `/api/listas/:id` | Dueño, admin, superadmin | Dueño: **baja física**, 204. Admin o superadmin sobre una **pública** ajena: **baja lógica** (la oculta), 200; con `?permanente=true`, **baja física**, 204. Sobre una **privada** ajena: **403** (también superadmin); 401; 404 |
| PATCH | `/api/listas/:id/restaurar` | admin, superadmin | 200 con la lista visible de nuevo (solo públicas); 401; 403 `user` o lista **privada** ajena; 404 |
| GET | `/api/sesiones` | Logueado | 200 `{ data }` con mis sesiones activas (las vencidas no aparecen): la actual primero (`current`), navegador, sistema, tipo de dispositivo, IP (si se conoce), inicio, última actividad y vencimiento. Sin tokens; 401 |
| DELETE | `/api/sesiones/:id` | Logueado | 204 cierra otra sesión mía; 400 si es la actual (se cierra con "Cerrar sesión"); 401; 404 no existe, venció o no es mía |
| DELETE | `/api/sesiones/otras` | Logueado | 200 `{ revoked }` con cuántas cerró (todas menos la actual); 401 |
| GET | `/api/sesiones/usuario/:userId` | admin, superadmin | 200 `{ data }` con las sesiones activas de ese usuario, mismo formato y sin tokens; 401; 403 `user`, o admin sobre un admin o superadmin; 404 usuario inexistente |
| DELETE | `/api/sesiones/usuario/:userId/:sessionId` | admin, superadmin | 204 cierra una sesión de ese usuario; 400 si es la propia actual; 401; 403; 404 usuario o sesión inexistente |
| DELETE | `/api/sesiones/usuario/:userId` | admin, superadmin | 200 `{ revoked }`: cierra todas las de ese usuario; 401; 403; 404 |
| GET | `/api/docs` | Público | Swagger UI (la especificación en `/api/docs/swagger.json`) |
| POST | `/api/perfil/contrasena` | Logueado | 204: agrega email y contraseña a una cuenta de GitHub o Google |
| POST | `/api/auth/change-password` | Logueado | (Better Auth, DF60) cambia la contraseña: `currentPassword`, `newPassword` (8 a 128) y `revokeOtherSessions`; 400 si la actual no coincide |
| GET | `/api/perfil/resumen` | Logueado | 200 `{ memberSince, counts, level }`: desde cuándo es miembro, contadores (vistos, para ver, me gusta, reseñas y listas) y nivel por títulos vistos (Espectador, Aficionado, Cinéfilo, Erudito, Leyenda) con el avance al próximo; 401 |
| POST | `/api/perfil/avatar` | Logueado | 200 con el usuario: sube la foto de perfil a Cloudflare R2 (`multipart/form-data`, campo `avatar`, JPG / PNG / WEBP de hasta 2 MB) y guarda solo su URL; borra la anterior si era nuestra; 400 si el archivo no sirve; 401; 503 si R2 no está configurado |
| DELETE | `/api/perfil/avatar` | Logueado | 204: quita la foto (vuelve la inicial) y la borra de R2 si era nuestra; una de Google o GitHub solo se desvincula; 401 |
| POST | `/api/agente/chat` | Logueado | 200 `{ reply, titles }`: el asistente contesta usando herramientas sobre nuestra base (buscar, con edad máxima y palabra clave; detalle; mis calificaciones; mis listas; recomendar; y títulos parecidos a los que nombra el usuario, DF63). Body `{ messages: [{ role, content }] }` (hasta 20 mensajes de 2.000 caracteres); no se guarda la conversación. 400; 401; 429 (20 por minuto); 502; 503 sin `GROQ_API_KEY` |
| GET | `/api/config` | Público | `{ googleEnabled }` |
| GET | `/health` | Público | Estado del servidor (fuera de `/api`) |
| * | `/api/auth/*` | Better Auth | Registro, login, logout, sesión, OAuth y `admin/*` (usuarios y roles). Los de sesiones de Better Auth (`list-sessions`, `admin/list-user-sessions`, `admin/revoke-user-session(s)`) están bloqueados (403): las sesiones van por `/api/sesiones`, que nunca devuelve tokens |

**Usuarios eliminados:** cuando un admin elimina a un usuario, se borran su cuenta, sus sesiones y sus **listas privadas**. Sus calificaciones y listas públicas quedan, con el autor como "Usuario eliminado", y se siguen pudiendo moderar ([DF36](docs/DECISIONES.md)).

Filtros de `/api/titulos` (todos opcionales y combinables): `page` y `limit` (de 1 a 60; 24 por defecto), `search` (título o título original, sin distinguir mayúsculas ni tildes), `type` (`movie` o `series`), `genre` (uno o varios separados por coma, ej.: `accion,comedia`), `yearFrom` y `yearTo` (año de estreno), `provider` (plataforma en Argentina, ej.: `Netflix`) y `featured` (`true` o `false`). Orden: `sort` (`popular` por defecto, `puntaje`, `recientes` —los estrenos más nuevos primero, solo lo ya estrenado hasta hoy (hora de Argentina)— o `titulo`) o, como antes, `sortBy` (`createdAt`, `title`, `releaseDate`, `tmdbRating`) con `sortOrder`; no se mezclan. Los valores para armar los filtros salen de `GET /api/titulos/filtros`. Solo para admin: `estado` (`activas`, `inactivas` o `todas`; por defecto `activas`; para cualquier otro rol se ignora). Un valor inválido da 400. Misma convención que películas, incluida la baja física con `?permanente=true`.

El recurso `/api/peliculas` del TP2 se sacó (DF65): el front usa solo `/api/titulos` (F3) y las direcciones viejas `/peliculas` y `/peliculas/:id` del front redirigen a `/titulos`. Para admin, `estado` (`activas`, `inactivas` o `todas`) en el listado; para cualquier otro rol se ignora.

### Documentación de la API (Swagger)

Especificación **Swagger 2.0** de todos los endpoints (títulos, inicio, deslizar, ¿Qué veo hoy?, calificaciones, listas, TMDB, sesiones, perfil, agente, sistema y los de Better Auth que usa la app), servida por el backend. Cubre las 55 rutas propias de la API (más `/health` y la propia especificación) y 16 operaciones de Better Auth, en la sección **Autenticación**: registro con email, login con email, logout, sesión actual, login social con Google/GitHub (inicio del flujo y callback), cambio de contraseña, editar perfil y cuentas vinculadas. Esos los maneja Better Auth, no un controlador propio:

| Entorno | Swagger UI | JSON |
|---|---|---|
| Local | <http://localhost:5173/api/docs> (con el back y el front corriendo) | <http://localhost:5173/api/docs/swagger.json> |
| Producción | <https://tp2-peliculas.onrender.com/api/docs> | <https://tp2-peliculas.onrender.com/api/docs/swagger.json> |

Para probar con "Try it out" los endpoints con candado, abrí Swagger desde la URL del **front** (las de la tabla) e iniciá sesión antes, en la app o con `POST /api/auth/sign-in/email` desde el mismo Swagger: la sesión es una cookie de Better Auth y el navegador la manda sola en el mismo dominio (no hace falta usar "Authorize"). Desde la URL directa del backend (`localhost:3000/api/docs` o `tp2-peliculas-api.onrender.com/api/docs`) se ve la documentación, pero no la sesión.

## 7. Funcionalidades

- **Opcionales de la consigna ya implementados:** login con Google (y GitHub), paginación en backend y frontend, panel de usuarios con cambio de roles (`/admin/usuarios`) **imágenes en almacenamiento externo** (Cloudflare R2, guardando en la base solo la URL: la foto de perfil se sube, cambia y quita desde `/perfil`, y el admin sube el póster y el fondo de los títulos cargados a mano desde el formulario de `/admin`), **API documentada con Swagger 2.0** (`/api/docs`, también desde el link "Documentación de la API" del footer) y **gestión de sesiones**: cada usuario ve y cierra las suyas en el perfil, y el admin las de otros desde `/admin/usuarios`. Además, **agente LLM integrado**: el [asistente](#asistente) conversacional de `/asistente`, que consulta los datos de la app mediante herramientas.
- **Autenticación:** registro y login con validaciones y mensajes de error visibles; logout con vuelta al inicio; las rutas privadas sin sesión redirigen al login y, después de entrar, vuelven a donde se iba; si no había una ruta previa (y al registrarse), se va al inicio.
- **Perfil:** **foto de perfil** con el botón de la cámara: se recorta en el navegador a un cuadrado de 512 × 512 (eso borra los datos de ubicación de las fotos de celular), se sube a Cloudflare R2 y aparece al instante en el header, las reseñas y las listas; "Quitar foto" vuelve a la inicial. Además, nombre de usuario único, nombre y apellido editables, cuentas de GitHub y Google vinculables, y contraseña agregable a una cuenta social. Quien ya tiene contraseña la cambia desde "Editar perfil → Cuentas vinculadas → Cambiar contraseña" (pide la actual y cierra las sesiones de los otros dispositivos).
- **Inicio** (`/`): carrusel a todo el ancho con los estrenos populares de los últimos 90 días (si el proveedor externo falla, las destacadas), con "Ver detalles" y "+ Quiero verla" (lo suma a "Para ver"; sin sesión pide entrar); "Tendencias de la semana"; "Recomendados para vos" según lo que calificaste alto (sin sesión, la invitación a registrarte); el acceso a "¿Qué veo hoy?"; y "Tendencias en CineBox" y "Populares" con filtro Todo / Películas / Series. Cada sección carga y falla por separado. El pie de página linkea al catálogo filtrado por género.
- **Modo deslizar** (`/deslizar`, desde el inicio, el menú del avatar o el pie de página; pide sesión): estrenos y novedades de a uno. En cada tarjeta se marca lo que se quiera, con botones que se prenden y se apagan: **Ya la vi** (con estrellas opcionales), **Quiero verla**, **Me gusta** y **Agregar a lista**. **Siguiente** pasa a la próxima (también arrastrando la tarjeta a cualquier costado) y **Deshacer** vuelve a las anteriores para corregirlas. Lo que pasás sin marcar no se guarda, pero no vuelve a salir mientras no recargues la página. Teclado: ← → para la siguiente, Z o Backspace para deshacer y 1 a 4 para marcar. Lo marcado queda en tu perfil y mejora las recomendaciones.
- **¿Qué veo hoy?** (`/que-veo-hoy`, desde el inicio, el menú o el pie de página; sin sesión también): tres preguntas (película o serie, qué ganas tenés y cuánto tiempo) y un título para ver hoy, con hasta 3 alternativas. **Dame otra** trae otras sin repetir y **Cambiar respuestas** vuelve a empezar. Las respuestas quedan en la dirección, así que el resultado se puede compartir. Con sesión no aparece lo que ya viste, se ordena según tus gustos y se puede marcar **Quiero verla** o **Ya la vi**.
- **Catálogo** (`/titulos`): películas y series para calificar, con pestañas Todo / Películas / Series, filtro por género, orden y paginación.
- **Descubrir** (`/descubrir`, en el menú, desde 1024 px y en el menú del avatar, y en el pie de página; sin sesión también): el catálogo con filtros por género (varios), año desde / hasta, plataforma (con su logo) y orden (Populares, Mejor puntaje, Recientes, A–Z), con pestañas Todo / Películas / Series y **paginación numerada** de 24 títulos ("Mostrando X–Y de Z"). Todo queda en la dirección (`?type=&genre=&yearFrom=&yearTo=&provider=&sort=&page=`): se puede compartir y "atrás" vuelve a los filtros anteriores. En el celular los filtros se abren con el botón "Filtros (n)". "Recientes" muestra primero los estrenos más nuevos, sin estrenos futuros (hasta hoy, hora de Argentina).
- **Detalle** (`/titulos/:id`): fondo con degradado, póster, datos, sinopsis, dirección o creadores, elenco, temporadas (series) y dónde verla en Argentina (plataformas con suscripción, según TMDB).
- **Calificaciones y reseñas** (en el detalle de cada título): resumen de la comunidad (promedio, cantidad, "la vieron", "les gusta" y distribución por estrellas). Con sesión: botones "Me gusta", "Ya la vi" y "Para ver" que se guardan al tocarlos, "Compartir", tu nota con estrellas de a media, fecha en que la viste, reseña de hasta 2.000 caracteres con aviso de spoilers, y borrar tu calificación. En series, el detalle califica la serie completa y cada temporada tiene su página (`/titulos/:id/temporada/:n`) con su nota, su resumen y sus reseñas. Las reseñas públicas se ven paginadas, con los spoilers tapados hasta que los mostrás. Sin sesión, "Iniciá sesión para calificar" lleva al login y vuelve al mismo título.
- **Navegación:** Inicio, **Catálogo**, Listas y Asistente siempre en el menú (y en la barra inferior del celular, junto con Buscar y Perfil); **Descubrir**, ¿Qué veo hoy? y Comunidad en el header desde 1024 px y, más chico, en el menú del avatar (¿Qué veo hoy? está en ese menú en todos los anchos).
- **Mis sesiones** (`/perfil`): los dispositivos con sesión abierta (ícono de computadora, celular o tablet, "Chrome en Windows", IP si se conoce, cuándo inició y la última actividad), con "Esta sesión" en la actual, "Cerrar" en las demás y "Cerrar todas las demás" con confirmación.
- **Mi actividad** (`/perfil`): pestañas Vistas, Me gusta, Para ver, Reseñas y **Mis listas** (con candado en las privadas y "Nueva lista").
- **Mis listas** (con sesión, botón junto al avatar): panel lateral con tus listas (portada, nombre, candado si es privada y cantidad), link a cada una y "+ Nueva lista".
- **Listas de la comunidad** (`/listas`, link "Listas" en la navegación): las listas públicas creadas por los usuarios, con portada de 4 pósters, dueño y cantidad de títulos, búsqueda por nombre y paginación; con sesión, "+ Crear mi lista" (pública o privada). En el detalle de un título, "Agregar a lista" abre tus listas con un check en las que ya lo tienen (tocar agrega o saca) y "+ Nueva lista" la crea con el título adentro. El detalle de una lista (`/listas/:id`) muestra los títulos en orden con su nota y "Compartir"; si es tuya, podés editar nombre, descripción y visibilidad, quitar títulos, reordenarlos con flechas y borrarla. Una lista privada ajena muestra el 404 de la app.
- **Búsqueda** (`/buscar`): una sola grilla con lo que ya está en CineBox primero y el resto de los resultados después, sin duplicados. Abrir uno que todavía no estaba lo suma al catálogo y lleva a su detalle; al volver, la grilla queda en el mismo orden.
- **Panel de administración** (`/admin`): ABM de títulos con pestañas **Activas / Inactivas / Todas**, búsqueda y filtros, alta manual, edición, destacar con un clic e "Importar títulos" desde TMDB (cantidades de películas y series, con resumen). En títulos activos, "Editar" y "Dar de baja" (baja lógica); en inactivos, "Restaurar" y "Eliminar definitivamente" (baja física). Cada baja tiene su propio modal de confirmación con Cancelar y Confirmar. Los cambios se reflejan solos en el catálogo público: un título dado de baja desaparece y su dirección muestra el 404 de la app.
- **Usuarios y sesiones** (`/admin/usuarios`): además de roles, bajas y eliminación, el botón "Sesiones" abre un panel con las sesiones abiertas de ese usuario, para cerrar una o todas. El admin lo ve solo en usuarios con rol `user`; el superadmin, en todos.
- **Listas** (`/admin/listas`): ABM completo. "+ Nueva lista" (nombre, descripción, pública o privada y títulos) y "Editar" (también los títulos: "+ Agregar títulos" abre el selector de pósters y se agregan varios de una vez), pestañas **Activas / Ocultas / Todas** y búsqueda por nombre. El admin crea las suyas y edita las suyas y las **públicas** ajenas; "Ocultar" (baja lógica, modal ámbar), "Restaurar" y "Eliminar definitivamente" (baja física, modal rojo). Las privadas ajenas aparecen con candado, "Editar" deshabilitado ("Las listas privadas solo las edita su dueño") y sin otras acciones (lo privado es del usuario).
- **Reseñas** (`/admin/resenas`): ABM completo. "+ Nueva reseña" (título elegido con el **selector de pósters**, temporada si es serie, puntaje, reseña y marcas; si ya existe una de ese título avisa y ofrece editarla) y "Editar" en cada fila, también de otros usuarios (con "Cambiar título" se mueve la reseña a otro título); pestañas **Activas / Ocultas / Todas**, filtro por título, "Ocultar" (baja lógica, modal ámbar), "Restaurar" y "Eliminar definitivamente" (baja física, modal rojo).
- Método `QUERY` además del GET para el listado, y página de privacidad (`/privacidad`).

### Asistente

Un chat para preguntar por el catálogo en lenguaje natural (`/asistente`, link **Asistente** en el menú y en la barra inferior; pide sesión). Un modelo de Groq contesta usando herramientas de solo lectura sobre la base de CineBox ([DF43 y DF44](docs/DECISIONES.md)):

- **Qué hace:** busca películas y series por nombre, género, tipo y años; cuenta de qué trata un título, quién lo dirige y dónde verlo; muestra tus calificaciones y tus listas; y recomienda según lo que calificaste alto, sin repetir lo que ya viste. Debajo de cada respuesta aparecen las tarjetas de los títulos nombrados.
- **Qué no hace:** no crea ni cambia nada, no habla de otros temas y no nombra títulos que no estén en CineBox. Como es un modelo de lenguaje, las respuestas pueden variar.
- **Conversación:** queda solo en la memoria de la página (Redux): podés abrir una tarjeta o ir a otra sección y volver. Se borra con "Nueva conversación", al cerrar sesión o al recargar; no se guarda en la base ni en el navegador. Los mensajes y los datos consultados se procesan en Groq (ver `/privacidad`).

**Cómo probarlo** (en local hace falta `GROQ_API_KEY` en `backend/.env`):

1. Ingresá con el usuario de prueba y abrí `/asistente`.
2. Tocá "Recomendame algo según lo que califiqué": responde con tarjetas; al tocar una, se abre el detalle, y con "Volver" la conversación sigue ahí.
3. Escribí "Buscá películas de crimen antes del 2000" y después "¿Quién dirige la primera?".
4. Preguntá algo ajeno ("¿Cuál es la capital de Francia?"): aclara que solo habla de películas y series.

El plan gratis de Groq tiene un tope por minuto: conviene dejar unos segundos entre preguntas. La API está documentada en Swagger, sección "Agente".

## 8. Deploy

Dos servicios de Render sobre este repositorio: el backend como **Web Service** (`backend/`) y el frontend como **Static Site** (`frontend/`, con rewrites `/api/*` → API y `/*` → `index.html`). La guía completa está en [`docs/DEPLOY.md`](docs/DEPLOY.md).

## 9. Metodología de trabajo

> El historial anterior a este PR corresponde al TP2 (commits directos a `main`, aprobado por el docente). Desde F0, todo cambio entra por Pull Request con descripción.

- Una rama por PR (`feat/…`, `fix/…`, `chore/…`, `docs/…`), commits chicos y convencionales, y PR a `main` con la plantilla de [`.github/pull_request_template.md`](.github/pull_request_template.md): qué se agregó, cómo verificarlo y qué requisitos de la consigna cubre.
- Merge con merge commit, para preservar el historial granular.
- Fases y PRs: [`docs/PLAN_FINAL.md`](docs/PLAN_FINAL.md). Consigna: [`docs/CONSIGNA_FINAL.md`](docs/CONSIGNA_FINAL.md).

## 10. Documentación del proyecto

- [`docs/CONSIGNA_FINAL.md`](docs/CONSIGNA_FINAL.md): consigna del TP Final y acuerdos con el docente.
- [`docs/PLAN_FINAL.md`](docs/PLAN_FINAL.md): fases, ramas y PRs.
- [`docs/DECISIONES.md`](docs/DECISIONES.md): registro de decisiones.
- [`docs/SPEC.md`](docs/SPEC.md): decisiones técnicas vigentes (modelos, endpoints, errores y rutas del frontend).
- [`docs/DISENO.md`](docs/DISENO.md): paleta, componentes y pantallas.
- [`docs/DEPLOY.md`](docs/DEPLOY.md): configuración de Render.
- Historia del TP2 en [`docs/tp2/`](docs/tp2/).

## 11. Créditos

<a href="https://www.themoviedb.org/"><img src="https://www.themoviedb.org/assets/2/v4/logos/v2/blue_short-8e7b30f73a4020692ccca9c88bafe5dcb6f8a62a4c6bc55cd9ba82bb2cd95f6c.svg" alt="TMDB" height="16"></a>

This product uses the TMDB API but is not endorsed or certified by TMDB. Datos e imágenes de películas y series: [The Movie Database (TMDB)](https://www.themoviedb.org/).
