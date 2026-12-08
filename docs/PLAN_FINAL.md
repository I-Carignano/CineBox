# PLAN FINAL — CineBox (TP Final MDW 2026)

Plan de fases para llevar el TP2 al trabajo final. Fuente de verdad de lo que se corrige: `docs/CONSIGNA_FINAL.md`. Decisiones técnicas vigentes: `docs/SPEC.md` (se actualiza en cada fase). Diseño: `docs/DISENO.md`.

> **Regla de oro.** Primero lo obligatorio (el 4), después los 6 opcionales (el 10), después el producto (lo tipo Glynbox). Si una tarea de producto pone en riesgo un obligatorio, gana el obligatorio.

## 0. Visión del producto

**CineBox** es una app para registrar, calificar y descubrir películas y series. El catálogo sale de TMDB (precargado más búsqueda bajo demanda). Cada usuario marca lo que vio, califica (0,5 a 5), reseña, guarda para ver, arma listas, y la app aprende sus gustos: recomendaciones, modo deslizar, "¿Qué veo hoy?", estadísticas, niveles y un agente conversacional que recomienda con datos reales de la base. Referencia visual y funcional: Glynbox (capturas en el proyecto de Claude), pero mejor resuelto.

## 1. Modelos propios (3, alumno individual)

Los tres tienen CRUD completo, panel de admin, vista pública, **baja lógica** (`active: false` + `deletedAt`, restaurable, oculta en lo público) y **baja física** (eliminación definitiva). Los usuarios, sesiones y cuentas de Better Auth **no cuentan**.

### 1.1 `Title` → `/api/titulos` (catálogo de películas y series)

Evoluciona el `Movie` del TP2 (`/api/peliculas` pasa a `/api/titulos` en F3, con migración de las 31 películas, que se corre solo en dev: DF30).

| Campo | Tipo | Notas |
|---|---|---|
| `type` | enum `movie` \| `series` | requerido |
| `title` / `originalTitle` | string | requerido / opcional |
| `overview` | string | sinopsis |
| `releaseDate` | Date | estreno (series: primer episodio) |
| `runtimeMinutes` | number | películas: duración; series: duración media del episodio |
| `genres` | string[] | normalizados a nuestra lista |
| `directors` | string[] | series: creadores |
| `cast` | `{ name, character }[]` | top 10 |
| `posterUrl` / `backdropUrl` | string (URL) | TMDB o R2 |
| `tmdbId` | number | único junto con `type`; `null` en altas manuales |
| `tmdbRating` | number | 0–10, informativo |
| `seasons` | `{ number, name, episodeCount, airDate }[]` | solo series |
| `providersAR` | `{ name, logoUrl, providerId }[]` | dónde verla en Argentina (TMDB watch providers); `providerId` y `watchLink` (página de TMDB para Argentina) son de DF74 |
| `source` | enum `tmdb` \| `manual` | |
| `featured` | boolean | para el carrusel de destacadas |
| `active` / `deletedAt` | boolean / Date | baja lógica |
| `createdBy` | string | admin que lo creó (manuales) |

**Permisos:** lectura pública. POST/PUT/PATCH/DELETE **solo `admin` y `superadmin`** (`requireRole`). Un `user` recibe **403**.

**Catálogo:** precarga desde TMDB (≈2.000 películas y ≈500 series populares) con un script y una acción de admin. **Búsqueda bajo demanda:** `GET /api/titulos?search=` devuelve lo local y `GET /api/tmdb/buscar?q=` lo que todavía no está; al abrir un resultado de TMDB, `GET /api/titulos/tmdb/:type/:tmdbId` lo trae y lo **cachea** (operación de sistema e idempotente: el `user` nunca usa el CRUD de Títulos).

### 1.2 `Rating` → `/api/calificaciones` (lo que cada usuario hace con un título)

| Campo | Tipo | Notas |
|---|---|---|
| `userId` | string | dueño (lo pone el server) |
| `titleId` | ObjectId → Title | requerido |
| `season` | number \| null | `null` = la serie o película completa; número = esa temporada |
| `score` | number | 0,5 a 5 en pasos de 0,5; opcional (podés marcar "la vi" sin puntuar) |
| `watched` | boolean | "La vi" |
| `liked` | boolean | "Me gusta" |
| `watchlist` | boolean | "Para ver" |
| `review` | string | reseña opcional (máx. 2.000) |
| `hasSpoilers` | boolean | |
| `watchedAt` | Date | fecha en que la vio (default: hoy si `watched`) |
| `active` / `deletedAt` | boolean / Date | baja lógica (moderación del admin) |

Índice único `(userId, titleId, season)`.

**Permisos:** lectura pública de reseñas activas. El `user` crea, edita y borra **solo las suyas** (403 sobre ajenas). `admin`/`superadmin`: todas, con moderación (baja lógica = ocultar reseña; física = eliminar).

### 1.3 `List` → `/api/listas`

| Campo | Tipo | Notas |
|---|---|---|
| `ownerId` | string | lo pone el server |
| `name` | string | requerido, 1–80 |
| `description` | string | opcional |
| `isPublic` | boolean | default `true` |
| `items` | `{ titleId, note, addedAt }[]` | orden = orden de la lista |
| `active` / `deletedAt` | boolean / Date | baja lógica |

**Permisos:** públicas visibles para todos; privadas solo para el dueño y el admin. El `user` gestiona **solo las suyas**. Admin: todas.

### 1.4 Colecciones de apoyo (no cuentan como modelo)

- `Follow` (F12): `{ followerId, followedId, createdAt }`.
- Puntos y nivel: **se calculan** a partir de Ratings y Lists (sin colección propia salvo que haga falta cachear).

## 2. Roles

| Acción | user | admin | superadmin |
|---|---|---|---|
| Ver catálogo, reseñas y listas públicas | ✅ | ✅ | ✅ |
| CRUD de **Títulos** | ❌ 403 | ✅ | ✅ |
| Sus calificaciones y listas | ✅ | ✅ | ✅ |
| Calificaciones y listas ajenas | ❌ 403 | ✅ (moderación) | ✅ |
| Panel admin (`/admin/*`) | ❌ (redirige con "sin permisos") | ✅ | ✅ |
| Usuarios: listar, dar de baja, eliminar, ascender a admin | ❌ | ✅ solo sobre `user` | ✅ sobre todos |
| Sesiones: ver y revocar | ❌ | ✅ solo de `user` | ✅ de todos |
| Cambiar roles | ❌ | ✅ solo `user → admin` | ✅ cualquiera |

Reglas que siguen del TP2: nadie se cambia el propio rol, el hook `user-management-guard` aplica las restricciones en el backend.

## 3. Flujo de trabajo con PRs (desde F0)

1. Una **rama por PR**: `feat/…`, `fix/…`, `chore/…`, `docs/…` (ej.: `feat/f4-calificaciones-backend`).
2. Commits chicos y convencionales dentro de la rama.
3. Push de la rama y PR a `main` con la plantilla (`.github/pull_request_template.md`): **qué se agregó, cómo verificarlo, requisitos de la consigna que cubre**.
4. Merge con **merge commit** (preserva el historial granular), borrar la rama, `git checkout main && git pull`.
5. `main` protegida con un ruleset: solo entra por PR. Render despliega solo con cada merge.

Cada modelo tiene **PRs separados de backend y frontend** (lo pide la consigna para la autoría).

## 4. Fases

Estado: ⏳ pendiente · 🔄 en curso · ✅ hecha.

### F0 — Setup del final ✅
- Mover los docs del TP2 a `docs/tp2/` (CONSIGNA, PLAN, CHECKLIST). `SPEC.md` sigue como spec viva (renombrar el título a "TP Final").
- Sumar `docs/CONSIGNA_FINAL.md`, `docs/PLAN_FINAL.md`, `docs/DISENO.md`, `.github/pull_request_template.md`, `CLAUDE.md` nuevo y logos en dorado (`frontend/public/brand-gold/`, sin activarlos todavía).
- README: nota de "corte" (historial previo = TP2, desde F0 todo por PR).
- Fuera del código (Nacho): ruleset de `main` en GitHub y cron job a `/health` cada 10 min.
- **PR:** `chore/f0-setup-final` — el primer PR del proyecto.

#### Hallazgos de la auditoría F0 (no contemplados en las fases)
Lo que la auditoría encontró y no estaba explícito en el plan. Lo ya cubierto (permisos de `user`, `mine`, baja lógica, logout, redirecciones, Swagger, sesiones) sigue en su fase.
- **F1 — datos existentes:** el seed ya crea las películas con `createdBy` = admin, pero en dev y prod pueden quedar películas creadas por usuarios `user` (incluida la de prueba "h" en prod). Revisarlas y reasignarlas al admin o borrarlas antes de quitar el permiso.
- **F1 — limpieza del modelo de dueño:** quitar `lib/ownership.ts` (`canModifyMovie`) y el `canWrite` con `"user"` de `movies.routes.ts`, el `mine` de los schemas (GET y QUERY), `MovieManager` con `scope="mine"`, la columna "Vos" y el link "Mis películas" del header.
- **F1 — baja lógica en todas las lecturas:** el filtro `active: true` va en el listado, en `QUERY` **y** en `GET /:id` (un inactivo da 404 en lo público); el admin necesita ver inactivos con un filtro propio.
- **F1 — login con email vacío:** hoy muestra "El email no tiene un formato válido"; la consigna pide errores claros para **campos vacíos** → mensaje "El email es obligatorio" antes de validar el formato (login y registro).
- **F8 — agente:** el repo del profe solo publicó la clase 14 (agente **sin memoria**: cada pregunta es independiente); la memoria es "clase 15" y todavía no está. El "historial de la conversación" de F8 depende de eso (o se resuelve mandando los últimos mensajes desde el front). `docs/SPEC.md` §2 dice "no se usa LangChain": se actualiza en F8. **Resuelto (DF43):** el front manda los últimos mensajes y no se usa LangChain.
- **F13 — `.env.example`:** tiene `NODE_ENV`, que hoy el código no lee; documentarla o sacarla en la tabla de variables.

### F1 — Obligatorios sobre lo existente ✅ (asegura el 4 con un modelo)
- Películas **solo admin/superadmin** en escritura: quitar el permiso de `user`, `/mis-peliculas` y el filtro `mine`. `user` → 403. Ajustar el seed (las películas pasan a ser del admin).
- **Baja lógica y física** en películas: `active`/`deletedAt`, endpoints o query para desactivar/restaurar y DELETE físico; el público solo ve activas; el panel admin muestra "Activas / Inactivas", con **modal** distinto para cada acción.
- **Logout → inicio (`/`)**. Ruta privada sin sesión → `/login` con vuelta a donde iba.
- Login/registro: errores visibles para campos vacíos y credenciales inválidas (verificar y completar).
- README: secciones obligatorias de 4.2 (integrantes y modelos, arquitectura) en borrador.
- **PRs (en este orden):** `fix/f1-permisos-backend` (#2), `fix/f1-permisos-y-redirecciones-frontend` (#3), `feat/f1-baja-logica-backend` (#4), `feat/f1-baja-logica-frontend`.
- **Al cerrar F1 (Nacho, en producción):** borrar la película de prueba "h" y la basura que hayan cargado users, con baja física desde el panel (DF26).

### F2 — Base de UI (paleta y layout) ✅
- ✅ Paleta B (ver `DISENO.md`) en `@theme`, modo oscuro, tipografía; marca CineBox en `public/brand/` (DF28) (PR `feat/f2-marca-y-tema`).
- ✅ Layout responsive: barra superior en desktop, **barra inferior** en mobile (Inicio, Buscar, Qué veo, Comunidad, Perfil); secciones futuras en una página "Próximamente" (PR `feat/f2-layout-responsive`).
- ✅ Login/registro en **una tarjeta con pestañas** ("Ingresar / Crear cuenta") y "o continuá con" Google y GitHub (PR `feat/f2-login-pestanas`).
- ✅ Componentes base en `components/ui/`: botón, chip, tarjeta, póster, estrellas con medias, carrusel horizontal, skeletons, estados vacío y error (el modal ya existía y tomó el tema en el PR 1).
- **PRs:** `feat/f2-marca-y-tema`, `feat/f2-layout-responsive`, `feat/f2-login-pestanas`.

### F3 — Títulos con TMDB ✅ (modelo 1)
- Migrar `Movie` → `Title` (`/api/titulos`), con script de migración de las 31 películas (corrido solo en dev; en prod ya estaban importadas de TMDB: DF30).
- Cliente TMDB (token en `.env`, idioma es-MX con respaldo en-US: DF29), import de populares (películas y series, con elenco, directores, temporadas y plataformas AR), búsqueda bajo demanda con caché.
- Detalle de título: backdrop, datos, elenco, temporadas, dónde verla, promedio de la comunidad.
- Crédito de TMDB en footer y README.
- Admin: CRUD de títulos (alta manual, edición, baja lógica/física, "destacado").
- **PRs:** `feat/f3-titulos-backend` (#9), `feat/f3-tmdb-import` (#10), `feat/f3-titulos-frontend` (#11). Producción con ~2.500 títulos de TMDB.
- El promedio de la comunidad en el detalle llega con las calificaciones (F4).

### F4 — Calificaciones ✅ (modelo 2)
- Backend `/api/calificaciones` con CRUD, validación, dueño, baja lógica/física y paginación.
- Front: acciones en el detalle (La vi / Me gusta / puntaje / Para ver / reseña), con temporada opcional en series; reseñas públicas en el detalle; panel admin de moderación.
- **PRs:** `feat/f4-calificaciones-backend`, `feat/f4-calificaciones-frontend`.

### F5 — Listas ✅ (modelo 3)
- Backend `/api/listas` con CRUD, dueño, visibilidad, baja lógica/física y paginación.
- Front: crear/editar listas, agregar desde el detalle, ver listas públicas, panel admin.
- **PRs:** `feat/f5-listas-backend`, `feat/f5-listas-frontend`.

### F6 — Swagger y sesiones ✅ (+2)
- **Swagger 2.0** (`swagger: "2.0"`) servido en `/api/docs`, con **todos** los endpoints propios y los principales de auth.
- Panel de **sesiones**: listar sesiones activas por usuario y revocar una o todas (`admin.listUserSessions`, `revokeUserSession(s)`), respetando las reglas de rol.
- Sesiones por `/api/sesiones`, sin tokens (DF37): cada usuario ve y cierra las suyas; el admin, las de otro usuario en `/api/sesiones/usuario/:userId` (DF17). Usuario eliminado: DF36.
- **PRs:** `feat/f6-swagger-sesiones-backend` (Swagger, `/api/sesiones` propias y de otros usuarios, DF36), `feat/f6-sesiones-frontend` (Mis sesiones en el perfil, panel "Sesiones" en `/admin/usuarios` y link "Documentación de la API" en el footer).

### F7 — Imágenes en Cloudflare R2 y perfil ✅ (+1)
- Bucket R2, subida desde el backend o con URL prefirmada; en Mongo **solo la URL**.
- Usos: **foto de perfil** y **póster/backdrop** de títulos cargados por el admin. Validar tipo y tamaño.
- **Foto de perfil subible** (DF32): subir, cambiar y quitar la foto desde el perfil; la URL va al `image` del usuario de Better Auth. El `Avatar` (DF33) ya muestra la foto si existe y cae a la inicial si no carga.
- **Perfil estilo Glynbox** (DF32): encabezado con la foto grande, nombre, @usuario y datos del perfil, sobre el que F11 suma contadores, nivel y pestañas.
- Backend (DF38): `POST` / `DELETE /api/perfil/avatar` (multer en memoria, JPG / PNG / WEBP hasta 2 MB verificados por bytes, clave `avatars/<userId>/<uuid>.<ext>`), borrado de la foto anterior si es nuestra y de todas al eliminar al usuario; `image` bloqueado en `update-user`.
- ✅ Foto de perfil (DF38): PR #24 backend y PR de frontend mergeados.
- Backend de las imágenes de títulos manuales (DF39): `PUT` / `DELETE /api/titulos/:id/poster` y `/backdrop` (solo admin; campo `imagen`, JPG / PNG / WEBP hasta 5 MB), **sharp** a póster 500×750 (2:3) y backdrop 1280×720 (16:9) en WEBP, clave `titulos/<id>/<poster|backdrop>-<timestamp>.webp`, borrado de la imagen anterior solo si es nuestra, **409** para títulos de TMDB y borrado en R2 al dar de baja física el título.
- ✅ Backend de póster/backdrop de títulos manuales (DF39).
- ✅ Frontend de póster/backdrop (DF39): `TitleImageUploader` en el formulario del admin (solo títulos manuales ya guardados; los de TMDB muestran una nota), validación de tipo y 5 MB en el navegador, "Quitar" con confirmación roja y el guardado con PUT que reenvía las URLs actuales para no vaciarlas.
- ✅ Backend del perfil (DF41): `GET /api/perfil/resumen` (`memberSince`, contadores de títulos distintos y nivel por títulos vistos: Espectador 0, Aficionado 10, Cinéfilo 30, Erudito 100, Leyenda 250) y filtro `type=movie|series` en `GET /api/calificaciones/mias`.
- ✅ Frontend del perfil estilo Glynbox (DF42): cabecera con foto, nombre, @usuario, rol de admin y "Miembro desde"; nivel con barra; contadores; pestañas Ya vi / Para ver / Me gusta en grilla de pósters con filtro película o serie; actividad reciente; menú (Editar perfil, Mis sesiones, Mis listas, Cerrar sesión). Sin redes sociales ni favoritas fijadas; con skeleton, vacío y error.
- **PRs:** `feat/f7-avatar-r2-backend` (foto de perfil en R2, DF38), `feat/f7-avatar-r2-frontend` (subir, cambiar y quitar la foto en el perfil, con recorte a 512×512 en el navegador), `feat/f7-titulos-imagenes-backend` (imágenes de títulos manuales, DF39, PR #26), `feat/f7-titulos-imagenes-frontend` (uploaders de póster y fondo en el panel de admin). `feat/f7-perfil-backend` (resumen y nivel, DF41, PR #29) y `feat/f7-perfil-frontend` (el perfil estilo Glynbox, DF42).

### F8 — Agente LLM ✅ (+1)
- **Groq** con `openai/gpt-oss-20b` por su API compatible con OpenAI y `fetch`, **sin LangChain** (DF43, reemplaza a DF20; las clases 14–15 quedan como referencia de estructura).
- ✅ Backend: `POST /api/agente/chat` (con sesión, 20 por minuto, sin streaming y sin guardar conversaciones) con herramientas sobre **nuestra base**: `buscar_titulos`, `detalle_titulo`, `mis_calificaciones`, `mis_listas`, `recomendar`. Responde texto y los títulos mencionados. Swagger, sección "Agente". `que_veo_hoy` como herramienta del asistente no se hace (DF58): la pantalla ya existe en F10.
- ✅ Frontend (DF44): página `/asistente` (en lugar de la burbuja flotante) con el historial solo en memoria, que se manda en cada pedido, tarjetas de los títulos, requiere sesión, estados de carga y error, y aviso de Groq en el chat y en `/privacidad`.
- **PRs:** `feat/f8-agente-backend`, `feat/f8-agente-frontend`.

### F9 — Home estilo Glynbox ⏳ (producto, DF31 y DF45 a DF48) · inicio ✅
- **Sin sesión (portada propia, no entró en el inicio):** hero con el logo de CineBox grande y una descripción, "Cómo funciona" (calificá, armá listas, descubrí), **carrusel infinito de pósters en movimiento** (respeta `prefers-reduced-motion`), últimas reseñas de la comunidad (F4) y CTA a registrarse. Hoy sin sesión se ve el mismo inicio, con la invitación a registrarse en "Recomendados para vos". A decidir.
- ✅ **Inicio (DF45 y DF46):** carrusel grande con los **estrenos populares** (DF47; de respaldo, las destacadas), acceso a **Modo deslizar** (habilitado en F10, DF52), **Tendencias de la semana** (DF48), **Recomendados para vos** (con sesión), el banner **"¿No sabés qué ver?"** (habilitado en F10, DF55), **Tendencias en CineBox** y **Populares**.
- ✅ Backend del inicio: `GET /api/inicio/recomendados`, `/tendencias` y `/populares` (un endpoint por sección) y `popularity` en `Title`. Las últimas reseñas usan un endpoint que ya existía. Quedaron fuera los estrenos (DF45).
- ✅ Backend del carrusel grande: `GET /api/inicio/tmdb-tendencias` (DF46), con importación bajo demanda, caché de 1 hora y respaldo en las destacadas.
- **Carrusel de estrenos (DF47, reemplaza a las tendencias):** ✅ backend `GET /api/inicio/estrenos` y front a todo el ancho con "+ Quiero verla". `/api/inicio/tmdb-tendencias` se queda para "Tendencias de la semana" (DF48).
- ✅ **Footer** en todas las páginas, en columnas: marca, CineBox, Géneros (catálogo filtrado) y Ayuda (Privacidad, documentación de la API, repositorio; Términos y Contacto se sacaron en DF69), con la atribución de TMDB abajo. Sin columna de Plataformas (el catálogo no filtra por plataforma) y sin página de **Términos** (a decidir).
- **Pendiente de F9:** nada de lo de arriba (Modo deslizar y ¿Qué veo hoy? ya están; el detalle de los dos está abajo, en F10).
- **Fuera de alcance:** guías / top 100, cumpleaños y actividad de amigos.
- **PRs:** `feat/f9-inicio-backend`, `feat/f9-tendencias-tmdb-backend`, `feat/f9-inicio-frontend` (incluye el footer), `feat/f9-carrusel-estrenos-backend`, `feat/f9-carrusel-estrenos-frontend`, `feat/f9-inicio-secciones-frontend`.

### F10 — Descubrir ⏳ (producto; solo faltan las recomendaciones mejoradas)
- Los accesos van en la home (F9): la tarjeta de Modo deslizar y el banner de ¿Qué veo hoy?.
- **Modo deslizar:** un póster por vez con La vi / Me gusta / puntaje / Para ver / Pasar; texto corto que explique para qué sirve (calificar lo que ya viste para mejorar tus recomendaciones). Excluye lo ya calificado.
  - ✅ Backend (DF51, `feat/f10-deslizar-backend`): `GET /api/deslizar` (sobre todo estrenos); las marcas usan el `PUT` de calificaciones.
  - ✅ Front (DF52, `feat/f10-deslizar-frontend`): página `/deslizar`; en cada tarjeta se marca (La vi, Quiero verla, Me gusta, Agregar a lista) y se avanza con Siguiente (botón, arrastre o flechas), con Deshacer hacia atrás; "Pasar" es Siguiente y no guarda nada; acceso desde el inicio y el menú.
  - ✅ Ajuste (DF53, `fix/f10-deslizar-backend`): sale "No me interesa" (`dismissed`) del backend, `GET /api/deslizar` recibe `exclude` con lo que ya se pasó y `npm run limpiar:dismissed` limpia los datos viejos.
- **¿Qué veo hoy?:** 3 preguntas (película o serie, qué ganas, cuánto tiempo) → un título principal y hasta 3 alternativas, sin lo visto, con "Dame otra".
  - ✅ Backend (DF54, `feat/f10-que-veo-backend`): `GET /api/que-veo-hoy`, público con sesión opcional. Sin la herramienta `que_veo_hoy` del asistente: decidido que no se hace (DF58).
  - ✅ Front (DF55, `feat/f10-que-veo-frontend`): la página `/que-veo-hoy` con las preguntas y el resultado, y el banner del inicio habilitado.
- **Descubrir:** filtros por tipo, género, año, plataforma y orden, con paginado real.
  - ✅ Backend (DF56, `feat/f10-descubrir-backend`): `GET /api/titulos` suma `genre` con varios valores, `yearFrom`, `yearTo`, `provider` y `sort` (`popular`, `puntaje`, `recientes`, `titulo`), con `limit` de hasta 60; nuevo `GET /api/titulos/filtros` (géneros por tipo, años y plataformas). La plataforma entra: `providersAR` ya está en Mongo.
  - ✅ Front (DF57, `feat/f10-descubrir-frontend`): la página `/descubrir` con pestañas Todo / Películas / Series, géneros (varios), plataforma con logo, años y orden, "Filtros (n)" en celular, el estado en la URL y paginación numerada con "Mostrando X–Y de Z" (opcional de paginación, backend y front). "Recientes" manda `yearTo` con el año en curso.
  - ✅ Ajustes (DF58, `fix/f10-ajustes-backend`): `sort=recientes` filtra lo ya estrenado (hasta hoy, hora de Argentina) y el asistente habla de "puntaje" sin nombrar TMDB.
- **Recomendaciones** por contenido: puntaje por géneros, directores y actores de lo que calificaste alto (≥ 4) y penalización de lo que calificaste bajo.
- **PRs:** `feat/f10-deslizar-backend`, `feat/f10-deslizar-frontend`, `feat/f10-que-veo-backend`, `feat/f10-que-veo-frontend`, `feat/f10-descubrir-backend`, `feat/f10-descubrir-frontend`, `feat/f10-recomendaciones`.

### Cierre de obligatorios (DF59, DF60) ⏳
Salió de la auditoría del 06/12: la consigna (§4.3, §4.4, §6.5) pide CRUD completo de **cada modelo** desde el panel de admin y `POST /api/<recurso>` para crear.
- ✅ Backend (DF59, `feat/admin-crud-calificaciones-listas-backend`): `POST /api/calificaciones` (201, 409 si ya existe; el `PUT` de upsert se mantiene); el admin y el superadmin crean a su nombre y editan listas **públicas** ajenas (`PATCH` y títulos de la lista; las privadas siguen siendo del usuario, 403); Swagger y README sin contraseñas.
- ✅ Front (DF60, `feat/admin-crud-calificaciones-listas-frontend`): en `/admin/resenas` y `/admin/listas`, alta y edición además de la moderación (formularios RHF + Zod, modales de baja ya existentes; 409 con "Editarla"; privadas ajenas con Editar deshabilitado) y "Cambiar contraseña" en el perfil (`authClient.changePassword` con `revokeOtherSessions`).
- ⏳ Fuera del código: cambiar las contraseñas de prod (admin, user, superadmin).

### Selector de títulos (DF61, DF62) ✅
Un selector con pósters para elegir títulos al crear o editar reseñas y listas (admin y usuario).
- ✅ Backend (DF61, `feat/selector-titulos-backend`): `GET /api/titulos?search=` sin distinguir tildes y por título original (`prisoners` → "Intriga"); `PATCH /api/calificaciones/:id` con `titleId` y `season` (404 / 400 / 409).
- ✅ Frontend (DF62, `feat/selector-titulos-frontend`): `TitlePicker` (modal de pantalla completa, búsqueda, pestañas, filtros de Descubrir y paginación; modos reseña y lista), cambiar el título de una reseña y "+ Agregar títulos" en listas (admin y usuario). Reemplaza al combo `TitleSearch`.
- ✅ Frontend mergeado (#54).

### Asistente: edad, palabras clave y parecidos (DF63)

- ✅ Backend (DF63, `feat/asistente-recomendaciones-backend`): `Title` con `certification`, `minAge`, `keywords`, `similarTmdbIds` y `tmdbVotes`; mapper de TMDB con clasificación (AR, si no US), palabras clave y recomendadas en el mismo pedido; `buscar_titulos` con `edadMaxima` y `palabraClave`; herramienta `titulos_parecidos` (puntaje determinista con motivos reales, `largo` para "más corto"); `recomendar` con el mismo puntaje; prompt y Swagger al día. **Falta en producción: `npm run resync:tmdb`.**
- ✅ Ajuste del chat (DF64, mismo PR): historial recortado en el backend, resultados de herramientas y prompt más chicos, un reintento ante el 429 de Groq con su `retry-after`, mensajes claros en el front (`lib/agent.ts`) y logs de tokens; el asistente conversa de cine y series en general y sigue el hilo.

### F11 — Perfil ⏳ (producto)
- Perfil público `/u/:username`: avatar (foto de F7 o inicial, DF33), nivel con barra de puntos, contadores (vistas, reseñas, seguidores, siguiendo), redes (Instagram, LinkedIn, Letterboxd).
- Pestañas: Perfil (actividad reciente), Ya vi, Para ver, Me gusta, Listas, Reseñas, Estadísticas; vista en grilla o carrusel. **Sin favoritas fijadas.**
- **Estadísticas** (aggregation pipelines): películas y series vistas, horas, vistas por mes, género, década, director y actor más vistos, mejor y peor calificada.
- **Nota (F7, DF41):** el `/perfil` propio ya tiene nivel con barra y contadores, con una regla más simple (títulos vistos: Espectador 0, Aficionado 10, Cinéfilo 30, Erudito 100, Leyenda 250). Al hacer F11 se decide si se reemplaza por los puntos de abajo o se deja.
- **Puntos y niveles:** calificar +1, reseña de 50+ caracteres +3, lista pública con 5+ títulos +2. Niveles: Espectador 0 · Aficionado 50 · Cinéfilo 150 · Crítico 350 · Experto 700 · Leyenda 1.500.
- **PRs:** `feat/f11-perfil-publico`, `feat/f11-estadisticas`, `feat/f11-niveles`.

### F12 — Comunidad ⏳ (extra, si hay tiempo)
- Seguir/dejar de seguir, buscar usuarios, feed de actividad de los que seguís, ranking por puntos.
- **PRs:** `feat/f12-seguir`, `feat/f12-feed-y-ranking`.

### F13 — Cierre y defensa ⏳
- Seed de los 3 modelos con datos de ejemplo en producción (la vista pública nunca vacía).
- README profesional final (ver `CLAUDE.md`), `.env.example` completo, Swagger completo.
- Checklist contra `CONSIGNA_FINAL.md` (requisito → dónde se cumple) en `docs/CHECKLIST_FINAL.md`.
- Auditoría: `git log --all -- "*.env"` vacío y búsqueda de secretos en el historial; todos los cambios desde F0 por PR con descripción.
- Prueba completa en producción siguiendo §6 de la consigna (Chrome).
- **Guía del coloquio** `docs/COLOQUIO.md`: para cada modelo, el recorrido formulario → estado (RTK Query) → ruta → middlewares → controller → service → Mongo, con archivos y líneas clave; preguntas probables y respuestas.
- Mail de entrega (plantilla en `CONSIGNA_FINAL.md` §7).

## 5. Mapa de requisitos → fases

| Requisito | Fase |
|---|---|
| PRs con descripción, sin commits directos | F0 en adelante |
| Baja lógica y física | F1 (películas), F3, F4, F5 |
| Logout al inicio, redirecciones, errores de login | F1 |
| README profesional | F1 (borrador) y F13 |
| 3 modelos con CRUD, admin y vista pública | F3, F4, F5 |
| Datos de ejemplo en todos los modelos | F3–F5 (seed) y F13 |
| Google · Paginación | ✅ TP2 (revalidar en F13) |
| Panel de sesiones y permisos | F6 (+ lo del TP2) |
| Swagger 2.0 | F6 |
| Imágenes en R2 | F7 |
| Agente LLM | F8 |
