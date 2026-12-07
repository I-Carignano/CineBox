# ESTADO — CineBox (TP Final)

_Actualizado: 07/12/2026_

> **CineBox** es el nombre nuevo de Cinema 24 (DF28). Las URLs de Render no cambian.

## Dónde estamos

| Fase | Estado |
|---|---|
| TP2 | ✅ Entregado (repo, front y back en Render, README, checklist, auditoría de secretos sin hallazgos) |
| F0 · Setup del final | ✅ PR #1 `chore/f0-setup-final` mergeado (merge commit `75fbff5`, 6 commits) |
| F1 · Obligatorios sobre lo existente | ✅ PRs #2 a #5 mergeados (26/11): permisos solo admin, logout a inicio, mensajes de login, baja lógica y física con panel y modales. En prod, la "h" y la basura de users borradas con baja física (DF26) |
| F2 · Marca, paleta, layout y login con pestañas | ✅ PRs #6 a #8 mergeados (27/11): marca CineBox y tema negro y dorado, layout responsive con barra inferior en mobile y componentes base, login y registro en una tarjeta con pestañas |
| F3 · Títulos con TMDB | ✅ PRs mergeados (28/11): #9 backend de `Title` (`/api/titulos`), #10 import y vinculación con TMDB, #11 frontend (catálogo, detalle, búsqueda y panel). Producción con ~2.500 títulos de TMDB en es-MX (DF29). Las 31 películas del TP2 se migraron solo en dev (DF30) |
| F4 · Calificaciones | ✅ PRs #13 y #14 mergeados (backend `/api/calificaciones` y frontend: acciones en el detalle, reseñas, Mi actividad y moderación), más datos extra de TMDB (#15, #16) |
| F5 · Listas | ✅ PRs #17 y #18 mergeados (backend `/api/listas` y frontend: listas de la comunidad, detalle, agregar desde el título y moderación), más navegación y "Mis listas" (#19, DF34) y ajustes de listas públicas (#20, #21, DF35) |
| F6 · Swagger y sesiones | ✅ PR #22 (backend: Swagger 2.0 en `/api/docs`, `/api/sesiones` propias y de otros usuarios sin tokens, DF36/DF37) y PR `feat/f6-sesiones-frontend` (Mis sesiones en el perfil, panel "Sesiones" en `/admin/usuarios` según DF17, link "Documentación de la API" en el footer) |
| F7 · Imágenes en Cloudflare R2 y perfil | ✅ Foto de perfil completa (DF38): PR #24 (backend: `POST`/`DELETE /api/perfil/avatar`, R2, borrado al eliminar al usuario) y PR `feat/f7-avatar-r2-frontend` (cámara en el perfil, recorte a 512×512 en el navegador que borra EXIF/GPS, "Quitar foto"). **Imágenes de títulos manuales completas (DF39)**: PR #26 (backend: `PUT`/`DELETE /api/titulos/:id/poster` y `/backdrop`, solo admin, sharp a 500×750 y 1280×720 WEBP, 409 para títulos de TMDB, borrado en R2 al reemplazar, quitar y dar de baja física) y PR `feat/f7-titulos-imagenes-frontend` (uploaders de póster y fondo en el formulario del admin, "Quitar" con confirmación, el guardado con PUT ya no vacía las imágenes). **Perfil estilo Glynbox completo (DF41 y DF42)**: PR #29 (backend: `GET /api/perfil/resumen` con contadores y nivel por títulos vistos, y filtro `type` en `/calificaciones/mias`) y PR `feat/f7-perfil-frontend` (encabezado con nivel y contadores, pestañas Perfil / Ya vi / Para ver / Me gusta / Listas / Reseñas con filtro por tipo, actividad reciente, menú con Editar perfil, Mis sesiones, Mis listas y Cerrar sesión, sin redes ni favoritas). **F7 cerrada** |
| F8 · Agente LLM | ✅ **Completa** (opcional +1; DF43 y DF44): PR #31 (backend: `POST /api/agente/chat` con Groq y 5 herramientas sobre nuestra base) y PR #32 `feat/f8-agente-frontend` (página `/asistente` con chat, sugerencias, tarjetas de títulos, errores con "Reintentar" y aviso de Groq en `/privacidad`). Probado contra `peliculas-dev`. **F8 cerrada** |
| F9 · Home estilo Glynbox | ⏳ **Inicio hecho**: backend (DF45, PR #33; DF46, PR #34) y front (PR `feat/f9-inicio-frontend`): home en `/` con el carrusel de tendencias de TMDB, recomendados, tendencias en CineBox, populares y footer nuevo. Probado contra `peliculas-dev` a 375 px y en escritorio, con y sin sesión. Después: PR #36 (textos de la interfaz sin nombrar TMDB) y PR `feat/f9-carrusel-estrenos-backend` (DF47: `GET /api/inicio/estrenos`, PR #37) y PR `feat/f9-carrusel-estrenos-frontend` (carrusel de estrenos a todo el ancho con "+ Quiero verla"). PR `feat/f9-inicio-secciones-frontend` (DF48: vuelve "Tendencias de la semana", banner "¿No sabés qué ver?", sin saludo en el carrusel y footer en columnas, PR #39). PR #40: Swagger y comentarios del backend describen `/api/inicio/tmdb-tendencias` como la fuente de "Tendencias de la semana" (ya no figura como reemplazada). PR #41: `/buscar` en una sola grilla (DF49). PR #42: al volver atrás se queda donde se estaba, en toda la app (DF50). El Modo deslizar sigue en F10; falta ¿Qué veo hoy? (hoy "Próximamente") |
| F10 · Descubrir | ⏳ (solo faltan las recomendaciones mejoradas) PR #43: backend del Modo deslizar (DF51: `GET /api/deslizar` y `dismissed` en Rating). PR #44: página `/deslizar` (DF52, sin "No me interesa"). PR #45: DF53, sale `dismissed` y `GET /api/deslizar` recibe `exclude`. PR #46: `GET /api/que-veo-hoy` (DF54). PR #47: página `/que-veo-hoy` (DF55). PR #48: `GET /api/titulos` con más filtros, orden `sort` y `limit` hasta 60, y `GET /api/titulos/filtros` (DF56). PR #49: página `/descubrir` con pestañas, filtros (géneros, plataforma, años, orden), "Filtros (n)" en celular, estado en la URL y paginación numerada (opcional de paginación en el front, DF57). Rama `fix/f10-ajustes-backend` (DF58): "Recientes" sin estrenos futuros (hasta hoy, hora de Argentina), el asistente no nombra TMDB y se descarta la herramienta `que_veo_hoy`. **F10 completa salvo las recomendaciones mejoradas** |
| Cierre de obligatorios (DF59) | ✅ en código; ⏳ falta cambiar las contraseñas de prod. **Backend mergeado (DF59, #51).** **Front hecho (DF60)**, mergeado (#52): en `/admin/resenas` y `/admin/listas`, "+ Nueva" y "Editar" (409 con "Editarla"; privadas ajenas con Editar deshabilitado) y "Cambiar contraseña" en el perfil. **Falta** cambiar las contraseñas de prod (ahora se puede desde la app) |
| Selector de títulos (DF61, DF62) | ✅ **Backend mergeado (DF61)**: la búsqueda de títulos ignora tildes (y busca en el original) y `PATCH /api/calificaciones/:id` acepta `titleId` y `season`. **Front mergeado (DF62, #54):** `TitlePicker` (pantalla completa, filtros de Descubrir, modos reseña y lista) en `/admin/resenas`, `/admin/listas`, el detalle de la lista y "Nueva lista" del usuario. Asistente (DF63): ver su fila |
| Asistente con edad, palabras clave y parecidos (DF63) | ✅ **Backend hecho**, rama `feat/asistente-recomendaciones-backend` a la espera de commit y merge: `Title` con `certification`, `minAge`, `keywords`, `similarTmdbIds` y `tmdbVotes`; herramienta `titulos_parecidos` con puntaje determinista y `motivos`; `edadMaxima` y `palabraClave` en `buscar_titulos`; `recomendar` con el mismo puntaje. **En producción hay que correr `npm run resync:tmdb`** (completa los campos nuevos; ~5 minutos para los ~2.500 títulos): sin eso, la edad y los parecidos no funcionan con los títulos viejos. Medido en `peliculas-dev` (175 títulos): clasificación 155, edad 153, palabras clave 166, recomendadas 175, votos 170. **DF64 (mismo PR; en Render hay que agregar `GROQ_FALLBACK_MODEL=openai/gpt-oss-120b`):** el segundo mensaje del chat ya no se corta por el límite de tokens de Groq (historial recortado, resultados más chicos, reintento con `retry-after`, mensajes claros y logs) y el asistente conversa de cine en general. **Ojo con los cupos de Groq** (8.000 tokens por minuto y 200.000 por día con `gpt-oss-20b`, ~40 mensajes por día): no gastarlos en pruebas antes de la defensa |
| Limpieza de cierre (DF65) | ✅ Mergeado (#56): se saca `/api/peliculas`, textos sin "TMDB" en la interfaz, edad del asistente con "+", login que vuelve bien, `/privacidad` completa, code-splitting y Prettier (commit aparte). Sin funciones nuevas |
| Cierre: Swagger de autenticación y datos demo (DF66) | ⏳ Rama `docs/cierre-swagger-auth-seed` a la espera de commit y merge: `change-password` y login social detallados en Swagger (55 rutas propias = 55 operaciones) y `npm run seed:demo` (6 listas públicas y 15 reseñas, con `--dry-run`). Falta correrlo en producción |
| F11–F13 | ⏳ |

### Plan de F2 (orden de PRs) ✅

| # | Rama | Qué |
|---|---|---|
| 1 | `feat/f2-marca-y-tema` | Marca CineBox (favicon, título, header, login), paleta negro y dorado en `@theme` (fuera los rojos `brand-*`), tipografías, borrar `cinema24-brand/` y `brand-gold/`, renombrar "Cinema 24" → "CineBox" en código y docs |
| 2 | `feat/f2-layout-responsive` | Barra superior en desktop, barra inferior en mobile, componentes base (botón, chip, tarjeta, póster, estrellas, modal, carrusel, skeletons) |
| 3 | `feat/f2-login-pestanas` | Login y registro en una tarjeta con pestañas y "o continuá con" Google y GitHub |

### Qué dejó F0

- Ruleset **"main protegida"** activo y verificado: deletion, non_fast_forward y pull_request (aprobaciones requeridas: 0). Un push directo a `main` se rechaza (GH013). Desde F0 todo entra por PR.
- `gh` instalado y autenticado como `I-Carignano`.
- Docs del TP2 en `docs/tp2/` (historial: conservan el nombre Cinema 24); docs del final, `CLAUDE.md`, `DECISIONES.md` y plantilla de PR en el repo.

## Producción

| Qué | URL |
|---|---|
| Frontend | https://tp2-peliculas.onrender.com |
| API | https://tp2-peliculas-api.onrender.com/api |
| Health (cron) | https://tp2-peliculas-api.onrender.com/health |
| Repo | https://github.com/I-Carignano/CineBox (el link viejo `TP2-Peliculas` redirige) |

Renombrar servicios en Render **no** cambia estas URLs. No se crean servicios nuevos (habría que rehacer los callbacks de OAuth).

Usuarios de prueba en producción: `superadmin@peliculas.com`, `admin@peliculas.com`, `user@peliculas.com` (las contraseñas ya no están en el README, DF59: solo en el mail de entrega; **cambiarlas en producción**, estuvieron en un repo público).

## Repos locales

```
~/source/"Repos VS code"/"TP2 - Peliculas - MYDW"/tp2-peliculas   ← el nuestro (remoto: I-Carignano/CineBox; la carpeta local conserva el nombre)
~/source/"Repos VS code"/"TP2 - Peliculas - MYDW"/mdw-2026-ref     ← el del profe (../mdw-2026-ref)
```

**Repo del profe (referencia permanente, solo lectura):** https://github.com/T-Arias/mdw-2026, clonado en `../mdw-2026-ref`. Claude Code lo puede leer. Para actualizarlo: `cd ../mdw-2026-ref && git pull`.

Agente de la clase (clase 14, la 15 todavía no salió): `langchain ^1.6.3`, `@langchain/core`, `@langchain/groq`, `zod 4`; `ChatGroq` con `openai/gpt-oss-20b` (`GROQ_MODEL`), temperature 0, streaming; `createAgent({ model, tools, systemPrompt, contextSchema })` con `recursionLimit 10`; herramientas con `tool(fn, { name, description, schema })` que llaman a los services; usuario por `runtime.context`; `POST /api/v1/agent/chat` con SSE (`token`, `tool`, `done`). Variables: `GROQ_API_KEY` (obligatoria) y `GROQ_MODEL`. **Nuestro asistente no usa LangChain ni SSE** (DF43): sirve de referencia para la separación `agent/` + services y el usuario fuera de los argumentos del modelo.

## Cuentas y credenciales (los valores van solo al `.env` o a Render, nunca acá)

| Servicio | Para qué | Estado |
|---|---|---|
| MongoDB Atlas | Bases `peliculas-dev` y `peliculas-prod` (no se renombran) | ✅ |
| GitHub OAuth (local y prod) | Login | ✅ (callbacks sin cambios; nombre visible opcional → "CineBox") |
| Google OAuth (publicado) | Login | ✅ (no tocar la pantalla de consentimiento hasta F13) |
| Render (Web Service y Static Site) | Deploy | ✅ (verificar que siga conectado al repo renombrado) |
| GitHub CLI (`gh`) | PRs | ✅ autenticado como `I-Carignano` |
| Ruleset "main protegida" | Todo por PR | ✅ verificado (GH013); sigue igual tras el rename |
| cron-job.org | Ping a `/health` cada 10 min | ✅ `CineBox keep-alive` (verificar historial en 200) |
| TMDB (API Read Access Token) | Catálogo | ✅ (token en `.env` local y en Render) |
| Cloudflare R2 | Imágenes | ✅ bucket, token y las 5 `R2_*` en `.env` local y en Render |
| **Groq** (API key, gratis) | Asistente (F8, DF43) | ✅ `GROQ_API_KEY` y `GROQ_MODEL` en `.env` local y en Render |

## Tareas fuera del código (pendientes, con la fase en que tocan)

| Tarea | Cuándo | Paso a paso |
|---|---|---|
| Renombrar el repo a `CineBox` | **Ya** (antes del PR 1 de F2) | GitHub → repo → Settings → General → Repository name `CineBox` → Rename. Después, en local: `git remote set-url origin https://github.com/I-Carignano/CineBox.git` |
| Render conectado al repo nuevo | Después del rename | En cada servicio → Settings → Build & Deploy → Repository debe decir `I-Carignano/CineBox`; si da error, Connect/Edit y elegir `CineBox` (rama `main`) |
| Cron job keep-alive | **Ya** | cron-job.org → Create cronjob (o editar el existente) → Title `CineBox keep-alive`, URL `https://tp2-peliculas-api.onrender.com/health`, cada 10 min → guardar y ver 200 en el historial |
| Fecha de la mesa y formato de la defensa | **Apenas la tengas** | Completar abajo; la entrega es por mail una semana antes |
| Cloudflare R2 (bucket + claves) | ✅ Hecho (F7) | Bucket, token y las 5 `R2_*` cargadas en `.env` local y en Render |
| Groq (API key) | ✅ Hecho (F8) | `GROQ_API_KEY` y `GROQ_MODEL` cargadas en `.env` local y en Render |
| Sacar contraseñas de prueba del README | ✅ Hecho (DF59) | Quedan solo en el mail de entrega. **Falta cambiarlas en producción** (siguen en el historial del repo) |

## Pendientes para completar

- [ ] Fecha de la mesa (la entrega es una semana antes): ______
- [ ] Qué explicó el profe sobre la mesa y la defensa (promoción, formato): ______

## Próximo paso

0. **Antes de la entrega (8/12):** mergear el front de DF60 (admin con alta y edición de reseñas y listas, y cambiar contraseña) y, ya desplegado, **cambiar las contraseñas de los 3 usuarios de prueba de producción** desde "Editar perfil → Cuentas vinculadas → Cambiar contraseña" (mandarlas por mail al docente).

1. **F10 · lo que sigue:** después del deploy de DF53, correr `npm run limpiar:dismissed` contra producción (README §3). Luego, las recomendaciones mejoradas. Al desplegar DF56, Mongoose crea 4 índices en `titles` (SPEC §4.2). A decidir si se hacen la portada sin sesión ("Cómo funciona", pósters en movimiento, reseñas) y las páginas de Términos y Contacto (PLAN_FINAL F9).
2. Correr `npm run resync:tmdb` contra producción **después de desplegar DF63** (completa `popularity`, la clasificación por edad, las palabras clave y las recomendadas, que el asistente necesita; unos 5 minutos) y marcar al menos 6 destacadas con imagen de fondo (respaldo del carrusel).
3. Después del merge de F8: revisar en el log de Render que no aparezca `[groq] desactivado` y hacer una pregunta en producción.
4. Pendiente de F6 en producción: correr el seed y el resync de TMDB contra prod, y revisar si `ipAddress` de las sesiones llega o queda vacía detrás de Render.
