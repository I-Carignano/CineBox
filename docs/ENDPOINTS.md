# Endpoints de la API

Referencia completa de los endpoints propios de la API de CineBox y de los de autenticación (Better Auth) que usa la app. La misma información, ejecutable con "Try it out", está en Swagger 2.0: `/api/docs` ([producción](https://tp2-peliculas.onrender.com/api/docs)). Una vista general del proyecto está en el [README](../README.md).

Base: `/api`. Los errores responden con el formato `{ success: false, error: { message, details? } }` (los de Better Auth, en `/api/auth/*`, con `{ code, message }`). Los listados devuelven `{ data, meta }` con `meta = { total, page, limit, totalPages }`. Códigos: 201 creado, 204 sin contenido, 400 validación, 401 sin sesión, 403 sin permisos, 404 inexistente.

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
| GET | `/api/inicio/comunidad` | Público | 200 `{ data: { reviews, lists, critics } }`: 6 reseñas recientes, 4 listas destacadas y 5 críticos en un solo pedido (DF72) |
| GET | `/api/comunidad/resenas` | Público | 200 `{ data, meta }`: reseñas recientes con texto (recortadas a 280 caracteres), de usuarios y títulos activos, con el título y el autor público (nombre, @usuario, foto y nivel). `page`, `limit` (1–50) y `type` (`movie`, `series`). 400 |
| GET | `/api/comunidad/listas` | Público | 200 `{ data, meta }`: listas públicas destacadas por cantidad de títulos y actualización, con dueño público, `itemsCount` y hasta 4 pósters. `page` y `limit`. 400 |
| GET | `/api/comunidad/criticos` | Público | 200 `{ data }`: ranking de usuarios con reseñas por nivel y cantidad de reseñas, con contadores de vistos, reseñas y listas públicas. `limit` (1–20, default 10). 400 |
| GET | `/api/comunidad/usuarios/:id` | Público | 200 `{ data }`: perfil público (nivel, fecha de alta, contadores, últimas reseñas y listas públicas). 400 id mal formado, 404 si no existe, está eliminado o dado de baja |
| GET | `/api/deslizar` | Logueado | 200 `{ data, meta }`: próximo lote del Modo deslizar, personal y de todas las épocas (DF70), sin lo que ya marcaste o tenés en una lista (`type`: `all`, `movie` o `series`; `limit` 1–20; `exclude`: ids de títulos separados por coma, hasta 200, para que no vuelvan). Cada marca se guarda con el `PUT` de calificaciones; 400; 401 |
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
| GET | `/api/perfil/resumen` | Logueado | 200 `{ memberSince, counts, level }`: desde cuándo es miembro, contadores (vistos, para ver, me gusta, reseñas y listas) y nivel por títulos vistos (10 niveles, de Espectador a Leyenda del cineclub, DF77) con el avance al próximo; 401 |
| POST | `/api/perfil/avatar` | Logueado | 200 con el usuario: sube la foto de perfil a Cloudflare R2 (`multipart/form-data`, campo `avatar`, JPG / PNG / WEBP de hasta 2 MB) y guarda solo su URL; borra la anterior si era nuestra; 400 si el archivo no sirve; 401; 503 si R2 no está configurado |
| DELETE | `/api/perfil/avatar` | Logueado | 204: quita la foto (vuelve la inicial) y la borra de R2 si era nuestra; una de Google o GitHub solo se desvincula; 401 |
| POST | `/api/agente/chat` | Logueado | 200 `{ reply, titles }`: el asistente contesta usando herramientas sobre nuestra base (buscar, con edad máxima y palabra clave; detalle; mis calificaciones; mis listas; recomendar; y títulos parecidos a los que nombra el usuario, DF63). Body `{ messages: [{ role, content }] }` (hasta 20 mensajes de 2.000 caracteres); no se guarda la conversación. 400; 401; 429 (20 por minuto); 502; 503 sin `GROQ_API_KEY` |
| GET | `/api/config` | Público | `{ googleEnabled }` |
| GET | `/health` | Público | Estado del servidor (fuera de `/api`) |
| * | `/api/auth/*` | Better Auth | Registro, login, logout, sesión, OAuth y `admin/*` (usuarios y roles). Los de sesiones de Better Auth (`list-sessions`, `admin/list-user-sessions`, `admin/revoke-user-session(s)`) están bloqueados (403): las sesiones van por `/api/sesiones`, que nunca devuelve tokens |

**Usuarios eliminados:** cuando un admin elimina a un usuario, se borran su cuenta, sus sesiones y sus **listas privadas**. Sus calificaciones y listas públicas quedan, con el autor como "Usuario eliminado", y se siguen pudiendo moderar ([DF36](DECISIONES.md)).

Filtros de `/api/titulos` (todos opcionales y combinables): `page` y `limit` (de 1 a 60; 24 por defecto), `search` (título o título original, sin distinguir mayúsculas ni tildes), `type` (`movie` o `series`), `genre` (uno o varios separados por coma, ej.: `accion,comedia`), `yearFrom` y `yearTo` (año de estreno), `provider` (plataforma en Argentina, ej.: `Netflix`) y `featured` (`true` o `false`). Orden: `sort` (`popular` por defecto, `puntaje`, `recientes` —los estrenos más nuevos primero, solo lo ya estrenado hasta hoy (hora de Argentina)— o `titulo`) o, como antes, `sortBy` (`createdAt`, `title`, `releaseDate`, `tmdbRating`) con `sortOrder`; no se mezclan. Los valores para armar los filtros salen de `GET /api/titulos/filtros`. Solo para admin: `estado` (`activas`, `inactivas` o `todas`; por defecto `activas`; para cualquier otro rol se ignora). Un valor inválido da 400. La baja física se pide con `?permanente=true`.

El recurso `/api/peliculas` del TP2 se sacó (DF65): el front usa solo `/api/titulos` (F3) y las direcciones viejas `/peliculas` y `/peliculas/:id` del front redirigen a `/titulos`.

## Autenticación (Better Auth)

Los maneja Better Auth y no un controlador propio; están documentados en la sección **Autenticación** de Swagger.

| Método | Ruta | Rol | Qué hace |
|---|---|---|---|
| POST | `/api/auth/sign-up/email` | Público | Registro con email y contraseña (nombre, apellido y @usuario) |
| POST | `/api/auth/sign-in/email` | Público | Ingreso con email y contraseña |
| POST | `/api/auth/sign-in/social` | Público | Inicio del ingreso con Google o GitHub |
| GET | `/api/auth/callback/{provider}` | Público | Vuelta del proveedor (`google` o `github`) |
| POST | `/api/auth/sign-out` | Logueado | Cierra la sesión |
| GET | `/api/auth/get-session` | Público | Sesión actual (o `null`) |
| POST | `/api/auth/change-password` | Logueado | Cambia la contraseña |
| * | `/api/auth/admin/*` | admin, superadmin | Usuarios y roles (listar, cambiar rol, dar de baja, reactivar y eliminar), con las restricciones de [`PERMISOS.md`](PERMISOS.md) |

## Swagger

La especificación **Swagger 2.0** la sirve el backend: `GET /api/docs` (Swagger UI) y `GET /api/docs/swagger.json`. Tiene las 55 rutas propias de la API y 16 operaciones de Better Auth, agrupadas por sección.

| Entorno | Swagger UI | JSON |
|---|---|---|
| Local | <http://localhost:5173/api/docs> (con backend y frontend corriendo) | <http://localhost:5173/api/docs/swagger.json> |
| Producción | <https://tp2-peliculas.onrender.com/api/docs> | <https://tp2-peliculas.onrender.com/api/docs/swagger.json> |

Para probar con "Try it out" los endpoints con candado, abrir Swagger desde la URL del **frontend** e iniciar sesión antes, en la aplicación o con `POST /api/auth/sign-in/email` desde el mismo Swagger: la sesión es una cookie de Better Auth y el navegador la envía solo en el mismo dominio.

## Asistente

`POST /api/agente/chat` (con sesión): un modelo de Groq responde con herramientas de solo lectura sobre los servicios de la API: busca por nombre, género, tipo, años y edad, cuenta de qué trata un título, muestra las calificaciones y listas del usuario, recomienda sin repetir lo ya visto y encuentra títulos parecidos. No crea ni modifica datos y la conversación no se guarda. En local requiere `GROQ_API_KEY`; el plan gratuito de Groq tiene un tope por minuto y por día.
