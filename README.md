<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="frontend/public/brand/logo-cinebox-dark-bg.png" />
    <img src="frontend/public/brand/logo-cinebox-light-bg.png" alt="CineBox" width="360" />
  </picture>
</p>

# CineBox

**CineBox** es una aplicación web full stack para descubrir, calificar y organizar películas y series: catálogo con filtros, calificaciones y reseñas, listas públicas y privadas, recomendaciones y un asistente conversacional. Trabajo Práctico Final de **Metodologías y Desarrollos Web** (UAI, 2026), con autoría individual de Ignacio Carignano.

| | URL |
|---|---|
| Aplicación (frontend) | <https://tp2-peliculas.onrender.com> |
| API | <https://tp2-peliculas-api.onrender.com/api> |
| Documentación de la API (Swagger 2.0) | <https://tp2-peliculas.onrender.com/api/docs> |
| Repositorio | <https://github.com/I-Carignano/CineBox> |

> **Aviso:** Render usa el plan gratuito. Si nadie usó la aplicación en los últimos ~15 minutos, el backend está dormido y **la primera carga puede tardar cerca de 50 segundos**.

![Inicio de CineBox](docs/capturas/01-inicio.webp)

## Índice

1. [Descripción](#1-descripción)
2. [Recorrido por la aplicación](#2-recorrido-por-la-aplicación)
3. [Integrante y modelos de datos](#3-integrante-y-modelos-de-datos)
4. [Stack y arquitectura](#4-stack-y-arquitectura)
5. [Ejecución local](#5-ejecución-local)
6. [Usuarios de prueba y roles](#6-usuarios-de-prueba-y-roles)
7. [API: endpoints y Swagger](#7-api-endpoints-y-swagger)
8. [Opcionales implementados](#8-opcionales-implementados)
9. [Decisiones clave](#9-decisiones-clave)
10. [Metodología de trabajo y documentación](#10-metodología-de-trabajo-y-documentación)
11. [Despliegue](#11-despliegue)
12. [Créditos](#12-créditos)

## 1. Descripción

Cualquier persona puede explorar el catálogo sin crear una cuenta. Quien se registra o ingresa (con email, Google o GitHub) puede marcar lo que vio, puntuar y reseñar, armar listas, recibir recomendaciones y conversar con un asistente que consulta los datos de la aplicación. Los administradores gestionan el catálogo, las reseñas, las listas y los usuarios desde un panel privado.

- **Catálogo:** películas y series con datos de TMDB (importados y guardados en la base) o cargadas a mano por un administrador.
- **Calificaciones:** "La vi", "Me gusta", "Para ver", puntaje de 0,5 a 5 y reseña, por título y por temporada.
- **Listas:** públicas o privadas, con títulos ordenados y notas.
- **Descubrimiento:** filtros por género, año y plataforma; Modo deslizar; "¿Qué veo hoy?"; recomendaciones según lo calificado.
- **Administración:** ABM completo de los tres modelos, con baja lógica, baja física y modales de confirmación.

## 2. Recorrido por la aplicación

Las capturas corresponden a la misma versión del código ejecutada en local con datos de prueba (las de ingreso y las de Swagger son de producción). Las que requieren sesión usan los [usuarios de prueba](#6-usuarios-de-prueba-y-roles).

### 2.1 Inicio (`/`)

![Inicio](docs/capturas/01-inicio.webp)

Carrusel de estrenos populares, tendencias de la semana, recomendados según lo calificado y rankings. Cada sección carga y falla por separado. **Cubre:** ruta pública con datos del backend (§4.4).

### 2.2 Catálogo (`/titulos`)

![Catálogo](docs/capturas/02-catalogo.webp)

Películas y series con pestañas por tipo, filtro por género, orden y paginación en backend (`?page=&limit=`) y frontend. **Cubre:** listado público del modelo Títulos y el opcional de paginación.

### 2.3 Detalle de un título (`/titulos/:id`)

![Detalle de un título](docs/capturas/03-detalle-titulo.webp)

Sinopsis, datos, reparto, temporadas y plataformas en Argentina. Con sesión se puede calificar, marcar y reseñar; sin sesión se invita a ingresar. **Cubre:** obtener por id (`GET /api/titulos/:id`) y el modelo Calificaciones.

### 2.4 Descubrir (`/descubrir`)

![Descubrir con filtros](docs/capturas/04-descubrir-filtros.webp)

Filtros por género (varios), año, plataforma y orden, con paginación numerada. Todo queda en la dirección, así que el resultado se puede compartir. **Cubre:** listado con filtros y paginación.

### 2.5 Modo deslizar (`/deslizar`, con sesión)

![Modo deslizar](docs/capturas/05-deslizar.webp)

Un póster por vez para marcar "Ya la vi", "Quiero verla" o "Me gusta", o agregarlo a una lista. Mejora las recomendaciones. **Cubre:** escritura de las propias calificaciones del usuario.

### 2.6 ¿Qué veo hoy? (`/que-veo-hoy`)

![¿Qué veo hoy?](docs/capturas/07-que-veo-hoy.webp)

Tres preguntas (tipo, ánimo y tiempo disponible) y una sugerencia con hasta tres alternativas. Funciona sin sesión; con sesión excluye lo ya visto. **Cubre:** consulta pública con datos del backend.

### 2.7 Asistente (`/asistente`, con sesión)

![Asistente, pantalla inicial](docs/capturas/06-asistente-vacio.webp)

Chat con un modelo de Groq que consulta la base mediante herramientas de solo lectura (buscar, detalle, calificaciones y listas del usuario, recomendar y títulos parecidos). **Cubre:** el opcional de agente LLM. Detalle en [Asistente](#asistente).

### 2.8 Listas de la comunidad (`/listas`) y detalle de una lista

![Listas de la comunidad](docs/capturas/08-listas-comunidad.webp)

![Detalle de una lista pública](docs/capturas/09-detalle-lista-publica.webp)

Las listas públicas de los usuarios, con portada de pósters, dueño y búsqueda por nombre; el detalle muestra los títulos en orden. Una lista privada ajena responde 404. **Cubre:** modelo Listas, listado y obtención por id.

### 2.9 Comunidad (`/comunidad`)

![Comunidad](docs/capturas/18-comunidad.webp)

Página pública y de solo lectura con tres pestañas, en este orden: **Ranking de críticos** (por nivel y cantidad de reseñas; es la que se ve al entrar), **Listas destacadas** (las mismas tarjetas de `/listas`) y **Reseñas recientes** (filtro Todo / Películas / Series y paginación numerada; con "ver más" si la reseña es larga y los spoilers tapados hasta tocarlos). La pestaña y la página van en la URL (`?tab=resenas&page=2`). Cada autor lleva a su **perfil público** (`/comunidad/usuarios/:id`, con nivel, contadores, últimas reseñas y listas públicas; nunca email ni rol) y el inicio cierra con una sección "De la comunidad" con los mismos tres bloques y en el mismo orden. En celular las pestañas se deslizan de costado (captura en [Versión móvil](#214-versión-móvil)). **Cubre:** el opcional de comunidad en su versión de solo lectura, sobre los tres modelos existentes.

### 2.10 Perfil y "Mis listas" (`/perfil`, con sesión)

![Perfil](docs/capturas/12-perfil.webp)

**Niveles.** El nivel sale de los títulos distintos que el usuario marcó como vistos:

| Nivel | Títulos vistos |
|---|---|
| Espectador | 0 |
| Espectador curioso | 10 |
| Aficionado | 50 |
| Entusiasta | 100 |
| Crítico | 200 |
| Experto | 350 |
| Cinéfilo | 550 |
| Cinéfilo experimentado | 800 |
| Cinéfilo veterano | 1200 |
| Leyenda del cineclub | 1800 |

![Mis listas en el perfil](docs/capturas/08b-mis-listas.webp)

Foto de perfil (se guarda en Cloudflare R2), nivel y contadores, actividad, reseñas, listas propias con "Nueva lista" y sesiones abiertas con la opción de cerrarlas. **Cubre:** CRUD de las propias listas y calificaciones, y los opcionales de imágenes externas y sesiones.

### 2.11 Ingreso y registro (`/login`, `/register`)

![Ingreso](docs/capturas/10-login.webp)

Una tarjeta con pestañas, validación en el cliente y mensajes de error visibles (campos vacíos, credenciales inválidas), más Google y GitHub. El cierre de sesión vuelve al inicio, y entrar por URL a una ruta privada sin sesión redirige al login. **Cubre:** §4.4 (login y registro, cierre de sesión, rutas privadas) y el opcional de Google.

### 2.12 Administración (`/admin`, solo admin y superadmin)

![Administrar títulos](docs/capturas/13-admin-titulos.webp)

**Títulos:** listado con pestañas Activas / Inactivas / Todas, búsqueda y filtros, alta manual, edición, destacado, importación desde TMDB, baja lógica (dar de baja, restaurar) y baja física (eliminar definitivamente), cada una con su modal de confirmación.

![Administrar reseñas](docs/capturas/14-admin-resenas.webp)

**Reseñas:** alta, edición (también de otros usuarios), ocultar y restaurar (baja lógica) y eliminar definitivamente (baja física).

![Administrar listas](docs/capturas/15-admin-listas.webp)

**Listas:** alta y edición, moderación de las públicas (ocultar, restaurar, eliminar). Las privadas ajenas aparecen sin acciones: lo privado es del usuario.

![Usuarios y roles](docs/capturas/16-admin-usuarios.webp)

**Usuarios:** cambio de roles, baja, reactivación y eliminación, y las sesiones abiertas de cada usuario (listar y cerrar). En la captura se reemplazaron los datos de personas ajenas a las cuentas de prueba.

![Selector de títulos con pósters](docs/capturas/17-admin-selector-titulos.webp)

**Selector de títulos:** pantalla completa con búsqueda, filtros y varios títulos de una vez, para armar reseñas y listas. **Cubre:** §4.4 (ruta privada de administración con el CRUD de cada modelo, modal de confirmación, un `user` sin acceso) y el opcional de panel de sesiones y permisos.

### 2.13 Documentación de la API (`/api/docs`)

![Swagger UI](docs/capturas/11-swagger-docs.webp)

![Sección Autenticación de Swagger](docs/capturas/11-swagger-autenticacion.webp)

Especificación Swagger 2.0 servida por el backend, con ejemplos de body y respuestas reales. **Cubre:** el opcional de Swagger. Detalle en [API](#7-api-endpoints-y-swagger).

### 2.14 Versión móvil

La interfaz es *mobile first*: en pantallas chicas el menú pasa a una barra inferior (Inicio, Catálogo, Qué veo hoy, Listas, Descubrir y Perfil) y arriba quedan Buscar, Asistente, Comunidad, Mis listas y, solo para admin, Administración.

| Inicio | Catálogo | Detalle | Deslizar | Perfil | Ingreso | Comunidad |
|---|---|---|---|---|---|---|
| <img src="docs/capturas/mobile-01-inicio.webp" width="150" alt="Inicio en móvil"> | <img src="docs/capturas/mobile-02-catalogo.webp" width="150" alt="Catálogo en móvil"> | <img src="docs/capturas/mobile-03-detalle-titulo.webp" width="150" alt="Detalle en móvil"> | <img src="docs/capturas/mobile-05-deslizar.webp" width="150" alt="Modo deslizar en móvil"> | <img src="docs/capturas/mobile-12-perfil.webp" width="150" alt="Perfil en móvil"> | <img src="docs/capturas/mobile-10-login.webp" width="150" alt="Ingreso en móvil"> | <img src="docs/capturas/mobile-18-comunidad.webp" width="150" alt="Comunidad en móvil"> |

## 3. Integrante y modelos de datos

Trabajo **individual**, aprobado por el docente con la condición de cubrir tres modelos, cada uno con su CRUD completo en backend y frontend.

| Integrante | Modelos a cargo |
|---|---|
| **Ignacio Carignano** | Títulos, Calificaciones y Listas |

Los usuarios, sesiones y cuentas de Better Auth no cuentan como modelos propios.

**Relaciones:** una calificación pertenece a un usuario y a un título; una lista pertenece a un usuario y referencia a muchos títulos (`items.titleId`). Los usuarios (`userId`, `ownerId`) se identifican con el id de Better Auth.

```mermaid
erDiagram
    USUARIO ||--o{ CALIFICACION : "califica (userId)"
    USUARIO ||--o{ LISTA : "arma (ownerId)"
    TITULO ||--o{ CALIFICACION : "titleId"
    LISTA }o--o{ TITULO : "items.titleId"
```

Los tres modelos tienen **baja lógica** (`active` + `deletedAt`: se oculta de lo público y se puede restaurar) y **baja física** (eliminación definitiva).

### 3.1 Títulos (`/api/titulos`)

Modelo **`Title`**: películas y series del catálogo, cargadas a mano por el admin (`source: manual`) o traídas de TMDB (`source: tmdb`) por el import de populares, la búsqueda bajo demanda o el carrusel del inicio.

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
| `providersAR` | lista de `{ name, logoUrl, providerId }` | dónde verlo en Argentina; `providerId` es el id de la plataforma en TMDB y la respuesta suma `homepage` (la home de la plataforma, solo lectura) |
| `watchLink` | texto (URL) o vacío | página "dónde ver" de TMDB para Argentina; la pone el import (vacía en las altas manuales) |
| `originalLanguage` | texto | opcional, código ISO del idioma original (ej.: `en`) |
| `originCountries` | lista de texto | países de origen en español (ej.: `Estados Unidos`), hasta 20 |
| `networks` | lista de texto | series: cadenas o plataformas que la emiten (ej.: `HBO`); películas: vacía |
| `source` | texto (enum) | `tmdb` o `manual`; por defecto `manual` |
| `featured` | booleano | destacado (respaldo del carrusel del inicio); por defecto `false` |
| `createdBy` | texto (id de usuario) | lo pone el servidor: quién lo cargó |
| `active` / `deletedAt` | booleano / fecha o vacío | baja lógica, igual que en películas |
| `createdAt` / `updatedAt` | fecha | automáticos |

### 3.2 Calificaciones (`/api/calificaciones`)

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

### 3.3 Listas (`/api/listas`)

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

## 4. Stack y arquitectura

| Capa | Tecnología |
|---|---|
| Backend | Node 22, Express 5, TypeScript, Mongoose 9, Zod 4; Cloudflare R2 con `@aws-sdk/client-s3`, multer y sharp (imágenes) |
| Autenticación | Better Auth 1.7: email y contraseña, GitHub y Google; plugins `admin` y `username` |
| Base de datos | MongoDB Atlas (NoSQL) |
| Frontend | React 19, Vite 8, TypeScript, React Router 7, React Hook Form + Zod 4, Redux Toolkit (RTK Query) + axios, Tailwind CSS 4 |
| Servicios externos | TMDB (catálogo), Cloudflare R2 (imágenes), Groq (asistente); siempre desde el backend |
| Despliegue | Render: backend como Web Service y frontend como Static Site |

Monorepo con dos carpetas: `backend/` (API REST) y `frontend/` (SPA).

```
Navegador ──▶ Frontend (Static Site) ──rewrite /api/*──▶ API Express ──▶ MongoDB Atlas
              React + RTK Query                          Better Auth        TMDB · Cloudflare R2 · Groq
```

El frontend llama siempre a `/api` en su mismo dominio: en local lo redirige el proxy de Vite y en producción, el rewrite de Render. Por eso no hace falta CORS y la cookie de sesión es del mismo origen.

**Capas del backend**, como en el repositorio de la materia:

```
routes ─▶ middlewares ─▶ controllers ─▶ services ─▶ models (Mongoose) ─▶ MongoDB
          authMiddleware (401)          lógica de    esquemas y
          requireRole (403)             negocio      validación
          validateBody / validateQuery (Zod, 400)
```

- **routes:** asocian método y ruta con sus middlewares y su controlador.
- **middlewares:** sesión (`authMiddleware`), rol (`requireRole`) y validación con Zod. Los errores responden con un formato único: `{ success: false, error: { message, details? } }`.
- **controllers:** capa HTTP; leen la solicitud, llaman al servicio y responden con el código que corresponde (201, 204, 400, 401, 403, 404).
- **services:** filtros, paginación y acceso a la base, sin conocimiento de HTTP.
- **models:** esquemas de Mongoose.

**Frontend:** la sesión sale únicamente de `useSession()` de Better Auth; los datos del servidor, de RTK Query (`frontend/src/store/api.ts`); los formularios usan React Hook Form con esquemas Zod. Las pantallas pesadas (Descubrir, asistente y administración) se cargan bajo demanda.

## 5. Ejecución local

### Requisitos previos

- **Node.js 22** y npm.
- Una base **MongoDB** (por ejemplo, un cluster gratuito de MongoDB Atlas).
- Una **OAuth App de GitHub** para el ingreso con GitHub. Google es opcional.
- Un token de lectura de **TMDB** para importar el catálogo.
- **Git Bash** u otra terminal compatible con bash (los comandos están escritos para Git Bash en Windows).

### Instalación y ejecución

Se usan **dos terminales**, una para cada carpeta.

```bash
# Terminal 1: backend
cd backend
cp .env.example .env      # completar los valores (ver la tabla de variables)
npm install
npm run seed              # usuarios de prueba, películas, títulos, calificaciones y listas de ejemplo (repetible)
npm run import:tmdb       # opcional: trae el catálogo de TMDB (necesita TMDB_TOKEN)
npm run dev               # API en http://localhost:3000

# Terminal 2: frontend
cd frontend
npm install
npm run dev               # aplicación en http://localhost:5173
```

Abrir <http://localhost:5173>. El frontend no usa variables de entorno. Otros comandos: `npm run build` (backend y frontend), `npm start` (backend compilado) y `npm run lint` (frontend).

### Scripts del backend

Todos se ejecutan en `backend/` y usan la base de `MONGODB_URI`. Para correrlos contra producción se antepone la variable en la terminal, sin guardarla en archivos: `MONGODB_URI="<uri de prod>" npm run <script>`.

| Comando | Qué hace |
|---|---|
| `npm run seed` | Crea los usuarios de prueba (superadmin, admin y user) y datos de ejemplo. Se puede repetir sin duplicar. |
| `npm run seed:demo` | Suma 6 listas públicas temáticas y 15 reseñas a nombre de los usuarios de prueba que ya existen (no crea usuarios ni cambia contraseñas). Idempotente. Imprime el nombre de la base y espera 5 segundos antes de escribir. `-- --dry-run` solo muestra qué haría. |
| `npm run seed:comunidad` | Suma 21 usuarios demo (rol `user`, email `@demo.cinebox.local`, uno o más en cada uno de los 10 niveles si hay títulos suficientes) con calificaciones, reseñas y listas públicas hasta completar 10 en total, para que la comunidad no se vea vacía. Requiere `SEED_DEMO_PASSWORD`. Idempotente; `-- --dry-run` muestra qué haría y `-- --reset` borra solo los datos de esos usuarios y los recrea. |
| `npm run import:tmdb` | Trae las películas y series más populares de TMDB (`-- --movies=40 --series=20` para una prueba chica). Actualiza sin tocar destacado, baja ni autor. |
| `npm run resync:tmdb` | Vuelve a traer de TMDB los títulos importados para completar campos nuevos (ej.: los títulos alternativos con los que se los busca por nombre) y refrescar puntajes y plataformas (`-- --limit=N`, `-- --type=movie\|series`). |
| `npm run migrate:titulos` | Migración única del TP2: copia las películas de la colección anterior a la de títulos. Se puede repetir. |
| `npm run link:tmdb` | Vincula con TMDB los títulos cargados a mano (`-- --dry-run` para ver antes). |
| `npm run listar:demo` | Solo lectura (DF80): tabla con nivel, @usuario, email y títulos vistos de los usuarios demo, un usuario por nivel primero; sirve para elegir con cuál entrar a ver cada ícono. No imprime contraseñas. |
| `npm run limpiar:dismissed` | Limpieza única (DF53) del campo `dismissed` de las calificaciones. |

### Variables de entorno

Van en `backend/.env`, a partir de `backend/.env.example`. El archivo `.env` **nunca** se versiona.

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
| `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` | Usuario admin que crea `npm run seed` | A elección |
| `SEED_USER_EMAIL` / `SEED_USER_PASSWORD` | Usuario común que crea el seed | A elección |
| `SEED_SUPERADMIN_EMAIL` / `SEED_SUPERADMIN_PASSWORD` | Superadmin que crea el seed | A elección |
| `SEED_DEMO_PASSWORD` | Contraseña común de los usuarios demo que crea `npm run seed:comunidad` (8 caracteres o más) | A elección; solo en el `.env` o en la terminal |
| `R2_ACCOUNT_ID` | Cuenta de Cloudflare (arma el endpoint `https://<id>.r2.cloudflarestorage.com`) | Cloudflare → *R2* → *Overview*: "Account ID" |
| `R2_ACCESS_KEY_ID` / `R2_SECRET_ACCESS_KEY` | Claves del token de R2 (solo backend, nunca se loguean) | Cloudflare → *R2* → *Manage R2 API Tokens* → *Create API token* (ver abajo) |
| `R2_BUCKET` | Bucket donde se guardan las fotos | El nombre del bucket que creaste |
| `R2_PUBLIC_URL` | URL pública del bucket, sin `/` al final: es la que se guarda en la base | Bucket → *Settings* → *Public access* → *R2.dev subdomain* (o un dominio propio) |
| `GROQ_API_KEY` | Asistente (solo backend, nunca se loguea). Si falta, `/api/agente/chat` responde 503 y el resto anda | console.groq.com → *API Keys* |
| `GROQ_MODEL` | Modelo del asistente. Vacío: `openai/gpt-oss-20b` | console.groq.com → *Models* (tiene que admitir *tool use*) |
| `GROQ_FALLBACK_MODEL` | Modelo de respaldo (opcional, DF64): si el principal da 429 (límite por minuto o por día), el mismo pedido va una vez a este, que tiene su propio cupo. Vacío: sin respaldo (se espera el `retry-after`). Sugerido: `openai/gpt-oss-120b` | console.groq.com → *Models* (con *tool use*; tiene que estar habilitado en la cuenta) |

**Cómo configurar Cloudflare R2** (imágenes de perfil y de títulos). Sin estas variables la app anda igual, pero subir una foto responde 503.

1. Cloudflare → *R2 Object Storage* → *Create bucket* (por ejemplo, `cinebox-imagenes`). Ese nombre va en `R2_BUCKET`.
2. En el bucket → *Settings* → *Public access* → habilitar el *R2.dev subdomain*. La URL que muestra (`https://pub-….r2.dev`) va en `R2_PUBLIC_URL`.
3. *R2* → *Manage R2 API Tokens* → *Create API token*: permiso **Object Read & Write**, aplicado **solo a ese bucket**. Copiar *Access Key ID* y *Secret Access Key* (el secret se ve una sola vez) a `R2_ACCESS_KEY_ID` y `R2_SECRET_ACCESS_KEY`.
4. El *Account ID* (en la página de R2) va en `R2_ACCOUNT_ID`.
5. Las mismas 5 variables se cargan en Render (Web Service del backend → *Environment*). Al arrancar, si falta alguna, el log dice cuál (solo el nombre).

## 6. Usuarios de prueba y roles

Cuentas de prueba creadas con el seed, para evaluar la aplicación en <https://tp2-peliculas.onrender.com/login>. Contienen únicamente datos de demostración.

| Rol | Email | Contraseña |
|---|---|---|
| `user` | `user@peliculas.com` | `User1234` |
| `admin` | `admin@peliculas.com` | `Admin1234` |
| `superadmin` | `superadmin@peliculas.com` | `Super1234` |

También se puede ingresar con **GitHub** o **Google**: quien lo hace queda como `user` y la primera vez elige su nombre de usuario.

La comunidad también tiene 21 usuarios de demostración (con email `@demo.cinebox.local`, creados con `npm run seed:comunidad`) para que el ranking, las reseñas y las listas se vean con vida. Todos usan una misma contraseña que no se publica; se pueden borrar con `-- --reset`.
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

**Acuerdos con el docente:** trabajo individual con tres modelos; catálogo solo del admin, y cada `user` escribe solo sus calificaciones y listas; corte de metodología en F0 ([sección 10](#10-metodología-de-trabajo-y-documentación)).

## 7. API: endpoints y Swagger

Base: `/api`. Los errores responden `{ success: false, error: { message, details? } }` y los listados `{ data, meta }`. La referencia completa (método, ruta, rol y respuestas de cada endpoint) está en [`docs/ENDPOINTS.md`](docs/ENDPOINTS.md) y, ejecutable, en **Swagger 2.0**.

### CRUD de los tres modelos

| Acción | Método y ruta | Rol | Respuestas |
|---|---|---|---|
| Listar títulos | `GET /api/titulos` | Público | 200 `{ data, meta }` (paginación `page`, `limit` y filtros); 400 query inválida |
| Obtener un título | `GET /api/titulos/:id` | Público | 200; 400 id mal formado; 404 inexistente o dado de baja |
| Crear título | `POST /api/titulos` | admin, superadmin | 201; 400 validación; 401; 403 `user` |
| Modificar título | `PUT` / `PATCH /api/titulos/:id` | admin, superadmin | 200; 400; 401; 403; 404 |
| Baja lógica / restaurar | `DELETE /api/titulos/:id` · `PATCH /api/titulos/:id/restaurar` | admin, superadmin | 200; 400; 401; 403; 404 |
| Baja física | `DELETE /api/titulos/:id?permanente=true` | admin, superadmin | 204; 400; 401; 403; 404 |
| Listar reseñas | `GET /api/calificaciones` | Público | 200 `{ data, meta }`; 400 |
| Mis calificaciones | `GET /api/calificaciones/mias` | Logueado | 200 `{ data, meta }`; 401 |
| Obtener una | `GET /api/calificaciones/:id` | Público | 200; 400; 404 inexistente u oculta |
| Crear | `POST /api/calificaciones` · `PUT /api/calificaciones/titulo/:titleId` | Logueado | 201 (el `PUT` crea o actualiza); 400; 401; 404; 409 si ya existe |
| Modificar | `PATCH /api/calificaciones/:id` | Dueño, admin, superadmin | 200; 400; 401; 403 `user` sobre una ajena; 404 |
| Eliminar | `DELETE /api/calificaciones/:id` (`?permanente=true`) · `PATCH …/restaurar` | Dueño, admin, superadmin | 204 baja física del dueño; 200 baja lógica del admin; 401; 403; 404 |
| Listar listas | `GET /api/listas` · `GET /api/listas/mias` | Público · Logueado | 200 `{ data, meta }`; 400; 401 |
| Obtener una lista | `GET /api/listas/:id` | Público | 200; 400; 404 inexistente, privada ajena u oculta |
| Crear lista | `POST /api/listas` | Logueado | 201; 400; 401; 404 título inexistente |
| Modificar lista | `PATCH /api/listas/:id` · `POST /DELETE /PUT /api/listas/:id/items…` | Dueño, admin (solo públicas ajenas), superadmin | 200 / 201; 400; 401; 403; 404 |
| Eliminar lista | `DELETE /api/listas/:id` (`?permanente=true`) · `PATCH …/restaurar` | Dueño, admin, superadmin | 204 baja física; 200 baja lógica; 401; 403; 404 |

### Endpoints auxiliares

| Grupo | Rutas | Rol |
|---|---|---|
| Catálogo externo (TMDB) | `GET /api/tmdb/buscar`, `GET /api/titulos/tmdb/:type/:tmdbId`, `POST /api/tmdb/importar` | Público (importar: admin) |
| Filtros y portadas | `GET /api/titulos/filtros`, `PUT` / `DELETE /api/titulos/:id/poster` y `/backdrop` | Público · admin |
| Inicio | `GET /api/inicio/estrenos`, `/tmdb-tendencias`, `/recomendados`, `/tendencias`, `/populares`, `/comunidad` | Público (recomendados: logueado) |
| Comunidad | `GET /api/comunidad/resenas`, `/listas`, `/criticos`, `/usuarios/:id` | Público |
| Descubrimiento | `GET /api/deslizar`, `GET /api/que-veo-hoy` | Logueado · público |
| Sesiones | `GET /api/sesiones`, `DELETE /api/sesiones/:id`, `/otras`, `GET` / `DELETE /api/sesiones/usuario/:userId…` | Logueado · admin (de otros) |
| Perfil | `GET /api/perfil/resumen`, `POST` / `DELETE /api/perfil/avatar`, `POST /api/perfil/contrasena` | Logueado |
| Asistente | `POST /api/agente/chat` | Logueado |
| Autenticación (Better Auth) | `POST /api/auth/sign-up/email`, `/sign-in/email`, `/sign-in/social`, `/sign-out`, `/change-password`, `GET /api/auth/get-session`, `/callback/{provider}`, `admin/*` | Público · logueado · admin |
| Sistema | `GET /health`, `GET /api/config`, `GET /api/docs`, `GET /api/docs/swagger.json` | Público |

### Documentación Swagger

Especificación **Swagger 2.0** servida por el backend, con las 55 rutas propias de la API y 16 operaciones de Better Auth, agrupadas por sección. La sección **Autenticación** documenta el registro con email, el ingreso con email, el cierre de sesión, la sesión actual, el ingreso con Google y GitHub (inicio del flujo y callback) y el cambio de contraseña; esos endpoints los maneja Better Auth y no un controlador propio.

| Entorno | Swagger UI | JSON |
|---|---|---|
| Local | <http://localhost:5173/api/docs> (con backend y frontend corriendo) | <http://localhost:5173/api/docs/swagger.json> |
| Producción | <https://tp2-peliculas.onrender.com/api/docs> | <https://tp2-peliculas.onrender.com/api/docs/swagger.json> |

Para probar con "Try it out" los endpoints con candado, abrir Swagger desde la URL del **frontend** e iniciar sesión antes, en la aplicación o con `POST /api/auth/sign-in/email` desde el mismo Swagger: la sesión es una cookie de Better Auth y el navegador la envía solo en el mismo dominio.

### Asistente

Chat de `/asistente` (con sesión). Un modelo de Groq responde con herramientas de solo lectura sobre la base ([DF43 y DF44](docs/DECISIONES.md)): busca por nombre, género, tipo, años y edad; cuenta de qué trata un título; muestra las calificaciones y listas del usuario; recomienda sin repetir lo ya visto y encuentra títulos parecidos. No crea ni modifica datos, no trata otros temas y no nombra títulos que no estén en CineBox. La conversación queda solo en la memoria de la página y no se guarda; los mensajes se procesan en Groq (ver `/privacidad`). En local requiere `GROQ_API_KEY`; el plan gratuito tiene un tope por minuto, por lo que conviene dejar unos segundos entre preguntas.

## 8. Opcionales implementados

| Opcional | Dónde verlo |
|---|---|
| Inicio de sesión con Google | Botón "Continuar con Google" en `/login`; callback `<URL del frontend>/api/auth/callback/google` |
| Paginación | `GET /api/titulos?page=&limit=` y paginación del catálogo, Descubrir, reseñas y listas |
| Administración de sesiones y permisos | `/admin/usuarios`: listar usuarios, cambiar roles y consultar o cerrar sesiones; "Mis sesiones" en `/perfil` |
| Agente LLM integrado | `/asistente` (Groq con tool calling sobre la base) |
| Comunidad (versión de solo lectura) | `/comunidad` y `/comunidad/usuarios/:id` (ranking de críticos, listas destacadas, reseñas recientes y perfiles públicos) y la sección "De la comunidad" del inicio |
| API documentada con Swagger 2.0 | `/api/docs`, con la totalidad de los endpoints |
| Imágenes en almacenamiento externo | Foto de perfil, y póster y fondo de títulos manuales, en Cloudflare R2 (en la base se guarda solo la URL) |

## 9. Decisiones clave

El registro completo está en [`docs/DECISIONES.md`](docs/DECISIONES.md); las técnicas vigentes, en [`docs/SPEC.md`](docs/SPEC.md).

- **Tres modelos** (Títulos, Calificaciones y Listas) en lugar de uno, por tratarse de un trabajo individual (DF01).
- **Corte de metodología en F0:** el TP2 se hizo con commits directos a `main` y, desde F0, todo entra por Pull Request (DF03).
- **Permisos en el backend:** el catálogo es solo del administrador; cada `user` escribe únicamente sus calificaciones y listas, y lo privado es del usuario, incluso frente al administrador (DF08, DF35).
- **Baja lógica y baja física** en los tres modelos, cada una con su endpoint y su modal (DF10).
- **Títulos de TMDB guardados en la base**, con el catálogo propio como fuente de la aplicación; las claves de terceros se usan solo en el backend.
- **Asistente sin LangChain:** el backend llama a la API de Groq con `fetch` y herramientas sobre los servicios propios (DF43), con modelo de respaldo ante el límite de uso (DF64).
- **Sesión por cookie del mismo origen** (rewrite de Render), sin CORS.
- **Mensajes de error unificados** y 500 sin detalles hacia el cliente.

## 10. Metodología de trabajo y documentación

> El historial anterior al PR #1 corresponde al TP2 (commits directos a `main`, aprobado por el docente). Desde F0, todo cambio entra por Pull Request con descripción.

- Una rama por PR (`feat/…`, `fix/…`, `chore/…`, `docs/…`), commits pequeños y convencionales, y PR a `main` con la plantilla de [`.github/pull_request_template.md`](.github/pull_request_template.md): qué se agregó, cómo verificarlo y qué requisitos de la consigna cubre.
- Merge con *merge commit*, para preservar el historial granular.

Documentación del proyecto:

- [`docs/CONSIGNA_FINAL.md`](docs/CONSIGNA_FINAL.md): consigna y acuerdos con el docente.
- [`docs/CHECKLIST_FINAL.md`](docs/CHECKLIST_FINAL.md): cada requisito de la consigna, dónde se cumple y cómo verificarlo.
- [`docs/ESTADO.md`](docs/ESTADO.md): estado de la entrega.
- [`docs/DECISIONES.md`](docs/DECISIONES.md), [`docs/SPEC.md`](docs/SPEC.md), [`docs/ENDPOINTS.md`](docs/ENDPOINTS.md), [`docs/DISENO.md`](docs/DISENO.md): decisiones, especificación técnica, endpoints y diseño.
- [`docs/PLAN_FINAL.md`](docs/PLAN_FINAL.md): fases y PRs.
- [`docs/DEPLOY.md`](docs/DEPLOY.md): configuración de Render.
- Historia del TP2 en [`docs/tp2/`](docs/tp2/).

## 11. Despliegue

Dos servicios de Render sobre este repositorio: el backend como **Web Service** (`backend/`) y el frontend como **Static Site** (`frontend/`, con rewrites `/api/*` → API y `/*` → `index.html`). Base de datos en MongoDB Atlas, imágenes en Cloudflare R2. La guía completa está en [`docs/DEPLOY.md`](docs/DEPLOY.md).

## 12. Créditos

<a href="https://www.themoviedb.org/"><img src="https://www.themoviedb.org/assets/2/v4/logos/v2/blue_short-8e7b30f73a4020692ccca9c88bafe5dcb6f8a62a4c6bc55cd9ba82bb2cd95f6c.svg" alt="TMDB" height="16"></a>

This product uses the TMDB API but is not endorsed or certified by TMDB. Datos e imágenes de películas y series: [The Movie Database (TMDB)](https://www.themoviedb.org/).
