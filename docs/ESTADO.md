# ESTADO — CineBox (TP Final)

_Actualizado: 07/12/2026 (estado de entrega)_

> **CineBox** es el nombre nuevo de Cinema 24 (DF28). Las URLs de Render no cambian.

## Estado de entrega (entrega por correo: 08/12/2026)

| Qué | Estado |
|---|---|
| Obligatorios de la consigna (§4.1 a §4.5) | ✅ Cumplidos en código, uno por uno en [`CHECKLIST_FINAL.md`](CHECKLIST_FINAL.md) |
| Opcionales | ✅ Los 6: Google, paginación, panel de sesiones y permisos, agente LLM, Swagger 2.0 e imágenes en R2 |
| PRs | ✅ 66 mergeados (#1 a #66), todos con descripción y verificación; `main` protegida |
| README | ✅ Rehecho para la entrega (#58): recorrido con capturas, modelos, ejecución local, usuarios de prueba, endpoints, opcionales y decisiones |
| Producción | ✅ Frontend y API arriba; 2.540 títulos, 7 listas públicas y 13 reseñas (datos de demostración con `seed:demo`) |
| Secretos | ✅ Historial sin secretos (`git log --all -- "*.env"` vacío) |
| Fases opcionales sin hacer | F11 (perfil social) y F12 (comunidad completa: seguir, feed). La Comunidad de solo lectura (DF72 y DF73) ya está: reseñas, listas, críticos y perfiles públicos |

**Pendiente antes de enviar el correo** (acciones personales, no de código):

- [ ] Probar en producción, a mano: registro, ingreso, cierre de sesión, `user` sin acceso a `/admin`, y el CRUD del `admin` en los tres modelos.
- [ ] Verificar que las contraseñas del README siguen siendo las vigentes en producción (si se cambian, actualizar la sección 6 del README).
- [ ] En Render: variable `GROQ_FALLBACK_MODEL=openai/gpt-oss-120b` y, si falta, `npm run resync:tmdb` contra producción.
- [ ] No gastar el cupo de Groq antes de la defensa: el asistente comparte la cuenta con producción.
- [ ] Enviar el correo (datos en el último apartado de `CHECKLIST_FINAL.md`).

**Después de la corrección:** cambiar las contraseñas de los tres usuarios de prueba desde "Editar perfil → Cuentas vinculadas → Cambiar contraseña" (están en el README por decisión del 07/12, DF67).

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
| Asistente con edad, palabras clave y parecidos (DF63) | ✅ **Backend mergeado (#55)**: `Title` con `certification`, `minAge`, `keywords`, `similarTmdbIds` y `tmdbVotes`; herramienta `titulos_parecidos` con puntaje determinista y `motivos`; `edadMaxima` y `palabraClave` en `buscar_titulos`; `recomendar` con el mismo puntaje. **En producción hay que correr `npm run resync:tmdb`** (completa los campos nuevos; ~5 minutos para los ~2.500 títulos): sin eso, la edad y los parecidos no funcionan con los títulos viejos. Medido en `peliculas-dev` (175 títulos): clasificación 155, edad 153, palabras clave 166, recomendadas 175, votos 170. **DF64 (mismo PR; en Render hay que agregar `GROQ_FALLBACK_MODEL=openai/gpt-oss-120b`):** el segundo mensaje del chat ya no se corta por el límite de tokens de Groq (historial recortado, resultados más chicos, reintento con `retry-after`, mensajes claros y logs) y el asistente conversa de cine en general. **Ojo con los cupos de Groq** (8.000 tokens por minuto y 200.000 por día con `gpt-oss-20b`, ~40 mensajes por día): no gastarlos en pruebas antes de la defensa |
| Limpieza de cierre (DF65) | ✅ Mergeado (#56): se saca `/api/peliculas`, textos sin "TMDB" en la interfaz, edad del asistente con "+", login que vuelve bien, `/privacidad` completa, code-splitting y Prettier (commit aparte). Sin funciones nuevas |
| Cierre: Swagger de autenticación y datos demo (DF66) | ✅ Mergeado (#57): `change-password` y login social detallados en Swagger (55 rutas propias = 55 operaciones) y `npm run seed:demo` (6 listas públicas y 15 reseñas, con `--dry-run`). Ya aplicado en producción (7 listas públicas y 13 reseñas visibles) |
| README final, checklist y capturas (DF67) | ✅ Mergeado (#58): README rehecho con capturas, `docs/CHECKLIST_FINAL.md`, `docs/ENDPOINTS.md` y este estado de entrega. Solo documentación |
| El asistente conversa y no repite (DF68) | ✅ Mergeado (#59): reintento si contesta vacío o con la lista primero, prompt con frase de entrada y cierre, `titulos_parecidos` con todo lo nombrado, nombres alternativos de TMDB (`alternativeTitles`, en el asistente y en la búsqueda pública), ninguna herramienta que recomienda (incluida `buscar_titulos`) devuelve lo ya mostrado, lo nombrado, lo no estrenado ni lo de menos de 300 votos, con red de seguridad en el código, y el texto sale sin asteriscos. Probado con Groq mockeado (`npm run probar:asistente`). **Falta correr `npm run resync:tmdb` en producción (~5 min)** |
| Navegación final (DF69) | ✅ Mergeado (#60), solo front: celular con Buscar · Asistente · Comunidad · Administración (solo admin) · Mis listas arriba y Inicio · Catálogo · Qué veo hoy · Listas · Descubrir · Perfil abajo; escritorio con barra ancha y con aire, íconos, insignia de nivel, "Salir" y menú del avatar (Mi perfil, Mis listas, Administración solo admin, Cambiar cuenta, Cerrar sesión); menú ☰ del perfil reducido; footer sin Términos ni Contacto |
| Recomendaciones personales (DF70) | ✅ PR #61 mergeado (solo backend): perfil de gustos (calificados, Me gusta, Quiero ver, listas y lo calificado mal que resta) para Deslizar, ¿Qué veo hoy? (con `meta.because`) y Recomendados; mezcla épocas (≤ 30 % de una década), azar entre los mejores, sin estrenos de TMDB en Deslizar. `npm run probar:recomendaciones` |
| Recomendaciones personales, frontend (DF71) | ✅ PR #62 mergeado (solo front): "Porque te gustó X" con link en ¿Qué veo hoy?, "Elegido según tus gustos" / "Títulos destacados de todas las épocas" en Deslizar y subtítulo nuevo en Recomendados |
| Comunidad, backend (DF72) | ✅ PR #63 mergeado (solo backend): `GET /api/comunidad/resenas`, `/listas`, `/criticos`, `/usuarios/:id` y `GET /api/inicio/comunidad`, públicos y de solo lectura, sin modelos nuevos; nunca devuelven email ni rol y excluyen usuarios eliminados o dados de baja. `npm run probar:comunidad` |
| Comunidad, frontend (DF73) | ✅ PR #64 mergeado (solo front): `/comunidad` con pestañas Ranking de críticos (por defecto), Listas destacadas y Reseñas recientes (URL con `?tab=&page=&type=`), `/comunidad/usuarios/:id` (perfil público) y la sección "De la comunidad" al final del inicio |
| Dónde ver, backend (DF74) | ✅ PR #65 mergeado (solo back): `Title.watchLink` (página de TMDB para Argentina, de `results.AR.link`, sin pedidos extra), `providersAR[].providerId` y `homepage` (home por plataforma, tabla `lib/streaming-platforms.ts`). En producción hace falta `npm run resync:tmdb` para completar los títulos existentes |
| Dónde ver, frontend (DF75) | ✅ PR #66 mergeado (solo front): cada logo de "Dónde verla en Argentina" es un link a `watchLink` (o a `homepage` si no hay; sin ninguno, sin link), con la línea "Tocá una plataforma para ver dónde está disponible" y sin nombrar a TMDB |
| Barra de escritorio (DF76) | ✅ Mergeado (#67): una fila con marca · bloque central (6 links, buscador siempre como campo, Asistente) · cuenta, en tres variantes (compacta 1024–1359, intermedia 1360–1639, amplia ≥ 1640 px), texto de 15 px; sin desborde de 1024 a 1920 px; el celular no cambia; capturas de escritorio rehechas |
| Niveles y usuarios demo (DF77) | ✅ Mergeado (#68): escala de 10 niveles (Espectador a Leyenda del cineclub) y `npm run seed:comunidad` (18 usuarios demo con gustos, calificaciones, 284 reseñas y listas públicas hasta 10 en total, `--reset` y `--dry-run`). Falta correrlo en producción |
| Insignia de nivel con nombres largos (DF78) | ✅ Mergeado (#69): la insignia de la barra tiene tope de 120 px con `…` y el nombre completo en `title` y `aria-label`; `LevelPill` y el perfil propio muestran los nombres largos completos (a dos líneas si hace falta); los 10 niveles verificados, el último sin "próximo"; sin desborde de 1024 a 1920 px ni en celular a 320, 375 y 420 px |
| Ícono propio para cada nivel (DF79) | ✅ Mergeado (#70): `LevelIcon` con los 10 íconos en SVG inline (estrellas, estrella fugaz, medalla, escudo, laureles y corona; azul solo para la Leyenda) en la insignia de la barra y las pastillas (14 px, sin cambiar el tope de 120 px ni los cortes de la barra) y en el perfil propio (44 px, con el próximo nivel a 18 px); verificado con los 10 niveles de 320 a 1920 px, sin desborde |
| Usuarios demo en los 10 niveles (DF80) | ✅ Mergeado (#71): `seed:comunidad` suma 3 usuarios demo (920, 1.300 y 1.900 vistos: Cinéfilo experimentado, Cinéfilo veterano y Leyenda del cineclub) y `npm run listar:demo` (solo lectura) muestra con quién entrar a ver cada nivel; probado en dev (dry-run, real, segunda corrida y `--reset`). **En producción falta correr los dos comandos** |
| Íconos de nivel más prolijos (DF81) | ✅ Mergeado (#72): un solo laurel reutilizable (hojas lanceoladas alternadas, versión simplificada hasta 20 px) para Cinéfilo, Cinéfilo experimentado (escudo) y Cinéfilo veterano (corona de 3 picos sobre corona de laureles); Crítico y Experto pasan a dorado (aro doble; disco con listones y destello), sin plata; verificado de 14 a 96 px |
| Laurel abierto de los íconos de nivel (DF82) | ⏳ Rama `fix/iconos-laurel-proporcion` (solo front) a la espera de commit y merge: el laurel de Cinéfilo, Cinéfilo experimentado y Cinéfilo veterano pasa a una U abierta (ramas cruzadas abajo con lazito, hasta ~3/4 del alto, abierta arriba), con aire entre el laurel y el símbolo, hojas más grandes y la corona del veterano separada arriba; verificado de 14 a 200 px |
| F11–F12 | ⏳ Opcionales sin hacer (perfil social y comunidad) |
| F13 · Cierre y defensa | ⏳ Entrega 08/12; defensa (mesa) 15/12 |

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

Usuarios de prueba en producción: `superadmin@peliculas.com`, `admin@peliculas.com` y `user@peliculas.com`. Por decisión del 07/12 (DF67) las contraseñas figuran en el README, sección 6, porque el docente las necesita para probar; cambiarlas después de la corrección.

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

1. **08/12 · entrega:** mergear el PR del laurel de los íconos de nivel (DF82) y correr `seed:comunidad` en producción (primero `-- --dry-run`, después `npm run listar:demo`; ver DF77 y DF80); correr `resync:tmdb` en producción (trae los links de plataformas, ~4 min; sin eso los íconos quedan sin link), probar el asistente con 2 mensajes, repasar los pendientes de "Estado de entrega" (arriba) y enviar el correo con el link al repo, la URL del frontend, los usuarios de prueba y los opcionales.
2. **Antes de la defensa (15/12):** preparar el recorrido del flujo de datos de cada modelo (formulario → estado → ruta → middleware → controlador → base) con el apoyo del README (sección 4), `SPEC.md` y `DECISIONES.md`.
3. **Después de la corrección:** cambiar las contraseñas de los usuarios de prueba en producción.
4. **Si hay tiempo (opcional):** F11 y F12, y revisar si `ipAddress` de las sesiones llega o queda vacía detrás de Render.
