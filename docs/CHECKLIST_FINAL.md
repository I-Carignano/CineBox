# CHECKLIST FINAL — CineBox (TP Final)

_Actualizado: 07/12/2026 (entrega: 08/12/2026)_

Cada requisito de [`CONSIGNA_FINAL.md`](CONSIGNA_FINAL.md), con su estado, dónde se cumple en el repositorio, cómo verificarlo en producción y el PR que lo introdujo. Se revisó contra el código y el historial del repositorio, no de memoria.

- **Producción:** frontend <https://tp2-peliculas.onrender.com> · API <https://tp2-peliculas-api.onrender.com/api> · Swagger <https://tp2-peliculas.onrender.com/api/docs>. Render usa el plan gratuito: la primera carga puede tardar ~50 s.
- **Usuarios de prueba** (`user`, `admin` y `superadmin`): en el [README, sección 6](../README.md#6-usuarios-de-prueba-y-roles).
- **Estados:** ✅ cumplido · ⏳ pendiente (acción personal, no es código) · ⚠️ observación.
- **PRs:** los números corresponden a <https://github.com/I-Carignano/CineBox/pulls?q=is%3Apr+is%3Amerged>. "TP2" significa que se construyó antes del corte de metodología (F0), con commits directos a `main` aprobados por el docente (ver §4.1).

## 4.1 Repositorio y metodología

| Requisito | Estado | Dónde se cumple | Cómo verificarlo | PR |
|---|---|---|---|---|
| Repo en GitHub, monorepo `backend/` + `frontend/`, con los integrantes como colaboradores | ✅ | <https://github.com/I-Carignano/CineBox> (trabajo individual: un integrante, dueño del repo) | Abrir el repo: carpetas `backend/` y `frontend/` | TP2 |
| Todo cambio entra por PR a `main`; sin commits directos | ✅ | Regla de repositorio "main protegida" (`pull_request`, sin borrado ni force push); `git log --first-parent --no-merges 75fbff5..main` no devuelve commits | GitHub → *Settings* → *Rules*; o el comando anterior | #1 (F0) a #58 |
| PRs con descripción: qué se agregó y **cómo verificarlo** | ✅ | [`.github/pull_request_template.md`](../.github/pull_request_template.md); los 57 PRs mergeados tienen la sección de verificación | `gh pr list --state merged --json body` | #1 |
| Historial granular, con mensajes descriptivos | ✅ | Más de 360 commits convencionales (`feat:`, `fix:`, `docs:`, `chore:`…) | `git log --oneline` | #1 a #58 |
| PRs propios que abarquen backend y frontend de cada modelo | ✅ | Títulos: #9, #10, #11. Calificaciones: #13, #14. Listas: #17, #18. Más moderación, CRUD de admin y selector: #20, #21, #51 a #54 | Pestaña *Pull requests* (todos de `I-Carignano`) | #9 a #54 |
| Ningún secreto versionado, tampoco en commits anteriores | ✅ | `.gitignore` excluye `.env`; solo se versiona `backend/.env.example` | `git log --all -- "*.env"` (0 resultados). Búsqueda en todo el historial de cadenas `mongodb+srv://usuario:clave@`, `gsk_…`, `ghp_…`, `GOCSPX-…`, `BETTER_AUTH_SECRET=…` y JWT: 0 resultados | #1 |
| `.env.example` con **todas** las variables, sin valores reales | ✅ | [`backend/.env.example`](../backend/.env.example): las 24 variables del backend, incluidas las del seed y las de Better Auth | Comparar con la tabla de variables del [README](../README.md#variables-de-entorno) | #1 y siguientes |

⚠️ Hasta el PR #1 (corte F0) el repositorio tuvo commits directos a `main`: es el TP2, y el docente aprobó el corte ("Si querés hacer un corte ahí para los siguientes avances, está bueno una PR"). Se aclara en el README (sección 10).

## 4.2 README profesional

| Requisito | Estado | Dónde se cumple | Cómo verificarlo | PR |
|---|---|---|---|---|
| Nombre y descripción funcional | ✅ | [README](../README.md): encabezado y [sección 1](../README.md#1-descripción) | Leer el README en GitHub | docs/readme-final |
| Integrantes y modelo a cargo | ✅ | [Sección 3](../README.md#3-integrante-y-modelos-de-datos): Ignacio Carignano, los tres modelos con campos y tipos | Ídem | docs/readme-final |
| Stack y breve descripción de la arquitectura | ✅ | [Sección 4](../README.md#4-stack-y-arquitectura): tabla de tecnologías, diagrama y capas | Ídem | docs/readme-final |
| Requisitos previos, instalación y ejecución local | ✅ | [Sección 5](../README.md#5-ejecución-local): requisitos, dos terminales, scripts | Seguir los pasos en una máquina limpia | docs/readme-final |
| Descripción de las variables de entorno | ✅ | [Sección 5, Variables de entorno](../README.md#variables-de-entorno), con dónde obtener cada una | Ídem | docs/readme-final |
| Pedido de CLAUDE.md (extra): URLs de producción, endpoints, roles y permisos, usuarios de prueba, opcionales, metodología y créditos TMDB | ✅ | Encabezado, secciones 6 a 12 y [`ENDPOINTS.md`](ENDPOINTS.md) | Ídem | docs/readme-final |

## 4.3 Backend

| Requisito | Estado | Dónde se cumple | Cómo verificarlo en producción | PR |
|---|---|---|---|---|
| Un modelo por integrante, mínimo 4 atributos de al menos 3 tipos | ✅ | [`Title.ts`](../backend/src/models/Title.ts), [`Rating.ts`](../backend/src/models/Rating.ts), [`List.ts`](../backend/src/models/List.ts): texto, número, fecha, booleano, listas y subdocumentos | Tablas de campos en el [README, sección 3](../README.md#3-integrante-y-modelos-de-datos) | #9, #13, #17 |
| API RESTful con CRUD completo por modelo (listar, obtener, crear, modificar, eliminar) | ✅ | [`titles.routes.ts`](../backend/src/routes/titles.routes.ts), [`ratings.routes.ts`](../backend/src/routes/ratings.routes.ts), [`lists.routes.ts`](../backend/src/routes/lists.routes.ts); controladores en `backend/src/controllers/` y servicios en `backend/src/services/`. Listar con GET (la consigna admite GET o QUERY) | Swagger: secciones *Títulos*, *Calificaciones* y *Listas*; o `GET /api/titulos`, `/api/calificaciones`, `/api/listas` | #9, #13, #17, #51 |
| Baja lógica y baja física | ✅ | `active` + `deletedAt` en los tres modelos; `DELETE /api/<recurso>/:id` (lógica) y `?permanente=true` (física); `PATCH …/restaurar` | Swagger: `DELETE /api/titulos/{id}` con y sin `permanente` (como admin); panel `/admin` | #4, #9, #13, #17, #21 |
| Validación de entrada en alta y modificación, con 400 y mensajes claros | ✅ | Esquemas Zod en `backend/src/schemas/` y middlewares [`validate.ts`](../backend/src/middlewares/validate.ts) (`validateBody`, `validateQuery`) | `POST /api/calificaciones` con body inválido (con sesión): 400 `{ success: false, error: { message, details } }` | #9, #13, #17 |
| Códigos HTTP: 201, 400, 401, 403, 404 | ✅ | Controladores y middlewares ([`auth.middleware.ts`](../backend/src/middlewares/auth.middleware.ts), [`error-handler.ts`](../backend/src/middlewares/error-handler.ts)); formato de error único | Sin sesión `POST /api/titulos` → 401; como `user` → 403; `GET /api/titulos/<id inexistente>` → 404 | #2, #9 |
| Registro, inicio y cierre de sesión, con usuarios y sesiones persistidos en la base | ✅ | Better Auth con adaptador de MongoDB: [`backend/src/lib/auth.ts`](../backend/src/lib/auth.ts) (colecciones `user`, `session`, `account`) | `POST /api/auth/sign-up/email`, `/sign-in/email` y `/sign-out` (Swagger, sección *Autenticación*); las sesiones se ven en `/perfil` | TP2, #22 |
| Roles `user` y `admin`; todo usuario nuevo recibe `user` | ✅ | `admin({ defaultRole: "user", adminRoles: ["admin", "superadmin"] })` en `auth.ts`; permisos en [`permissions.ts`](../backend/src/lib/permissions.ts); `requireRole` | Registrar un usuario y consultar `GET /api/auth/get-session`: `role: "user"` | TP2, #2 |

## 4.4 Frontend

| Requisito | Estado | Dónde se cumple | Cómo verificarlo en producción | PR |
|---|---|---|---|---|
| Ruta pública que muestre datos del backend | ✅ | `/`, `/titulos`, `/titulos/:id`, `/descubrir`, `/listas` en [`router/index.tsx`](../frontend/src/router/index.tsx); datos por RTK Query ([`store/api.ts`](../frontend/src/store/api.ts)) | Abrir <https://tp2-peliculas.onrender.com/titulos> sin sesión | #11, #35 |
| Login y registro con validaciones y mensajes de error visibles | ✅ | [`Auth.tsx`](../frontend/src/pages/Auth.tsx), [`LoginForm.tsx`](../frontend/src/components/LoginForm.tsx), [`RegisterForm.tsx`](../frontend/src/components/RegisterForm.tsx), esquemas en [`auth.schema.ts`](../frontend/src/schemas/auth.schema.ts) | En `/login`: enviar vacío y con credenciales inválidas | #3, #8 |
| Cierre de sesión con redirección al inicio | ✅ | `handleLogout` en [`Layout.tsx`](../frontend/src/layouts/Layout.tsx): `signOut()` y `window.location.replace("/")` | Menú del avatar → "Cerrar sesión": vuelve a `/` | #3 |
| Ruta privada de administración con el CRUD de cada modelo (listado, alta, modificación y eliminación) | ✅ | `/admin` (títulos), `/admin/resenas` (calificaciones), `/admin/listas` (listas) y `/admin/usuarios`: [`AdminTitles.tsx`](../frontend/src/pages/AdminTitles.tsx), [`AdminReviews.tsx`](../frontend/src/pages/AdminReviews.tsx), [`AdminLists.tsx`](../frontend/src/pages/AdminLists.tsx), [`AdminUsers.tsx`](../frontend/src/pages/AdminUsers.tsx) | Ingresar como `admin` y recorrer las 4 pestañas del panel | #11, #14, #18, #52 |
| Las operaciones del CRUD se reflejan en la vista pública | ✅ | RTK Query invalida las etiquetas (`Titles`, `Ratings`, `Lists`) tras cada escritura | Dar de baja un título en `/admin`: desaparece del catálogo y su URL muestra el 404 de la app; restaurarlo lo devuelve | #11, #14, #18 |
| Modal de confirmación antes de toda eliminación, con cancelar y confirmar | ✅ | [`ConfirmDialog.tsx`](../frontend/src/components/ConfirmDialog.tsx) y [`TitleDeleteDialog.tsx`](../frontend/src/components/TitleDeleteDialog.tsx): modal ámbar (baja lógica) y rojo (baja física) | "Dar de baja" y "Eliminar definitivamente" abren el modal; "Cancelar" no cambia nada | #5, #11, #14, #18 |
| Ruta privada sin sesión → login; un `user` no accede al panel | ✅ | [`ProtectedRoute.tsx`](../frontend/src/router/ProtectedRoute.tsx) (con `roles`): sin sesión redirige a `/login`; un `user` vuelve a `/perfil` con "No tenés permisos". Además, el backend responde 401 y 403 | Sin sesión, abrir `/admin` o `/perfil`: va a `/login`. Como `user`, abrir `/admin`: vuelve a `/perfil` | #3 |
| Formularios con validación del lado del cliente | ✅ | React Hook Form + Zod con `noValidate`: esquemas en `frontend/src/schemas/` (`auth`, `title`, `rating`, `list`, `chat`) | Enviar los formularios vacíos o con datos inválidos | #8, #11, #14, #18 |
| Estado global con la librería elegida | ✅ | Redux Toolkit + RTK Query: [`store/index.ts`](../frontend/src/store/index.ts), [`store/api.ts`](../frontend/src/store/api.ts); la sesión sale de `useSession()` de Better Auth | Redux DevTools; el estado se comparte entre pantallas | #11 |

## 4.5 Despliegue

| Requisito | Estado | Dónde se cumple | Cómo verificarlo | PR |
|---|---|---|---|---|
| Frontend y backend en la nube con URL pública | ✅ | Render: Static Site (frontend) y Web Service (backend); guía en [`DEPLOY.md`](DEPLOY.md) | <https://tp2-peliculas.onrender.com> y <https://tp2-peliculas-api.onrender.com/health> | TP2 |
| Base NoSQL en la nube | ✅ | MongoDB Atlas | Los datos que muestra la aplicación vienen de ahí | TP2 |
| Autenticación operativa en producción | ✅ (ver nota) | Better Auth con cookie del mismo origen (rewrite `/api/*`); `GET /api/config` devuelve `googleEnabled: true` | Ingresar en `/login` con un usuario de prueba, o registrar uno nuevo | #8 |
| Datos de ejemplo en todos los modelos; la vista pública no puede estar vacía | ✅ | Títulos: importados de TMDB (2.540 en producción al 07/12). Calificaciones y listas: `npm run seed:demo` (6 listas públicas y 15 reseñas) | <https://tp2-peliculas-api.onrender.com/api/titulos?limit=1> (`meta.total` 2540), `/api/calificaciones` (13 reseñas) y `/api/listas` (7 listas públicas) | #10, #57 |

⚠️ Nota: la verificación de ingreso, registro y de las pantallas con sesión **en producción** debe repetirse manualmente antes del envío (esta revisión no ingresó con contraseñas en producción; solo consultó endpoints públicos). Las capturas con sesión del README salen de la misma versión del código ejecutada en local.

## 4.6 Coloquio

| Requisito | Estado | Dónde se cumple | Cómo verificarlo | PR |
|---|---|---|---|---|
| Exponer el flujo de datos de cada modelo de extremo a extremo (formulario, estado, ruta, middleware, controlador y base) y responder por los otros | ⏳ | Material de apoyo: [README, sección 4](../README.md#4-stack-y-arquitectura) (capas), [`SPEC.md`](SPEC.md) y [`DECISIONES.md`](DECISIONES.md) | Preparación personal para la mesa (15/12) | — |

## 5. Opcionales (+1 cada uno)

| Opcional | Estado | Dónde se cumple | Cómo verificarlo en producción | PR |
|---|---|---|---|---|
| Inicio de sesión con Google | ✅ | [`auth.ts`](../backend/src/lib/auth.ts) (proveedor `google`) y [`SocialLogin.tsx`](../frontend/src/components/SocialLogin.tsx) | "Continuar con Google" en `/login`; `GET /api/config` → `googleEnabled: true`. Callback: `https://tp2-peliculas.onrender.com/api/auth/callback/google` | TP2 ⚠️ |
| Paginación en backend y frontend | ✅ | `?page=&limit=` en `/api/titulos` (y en calificaciones y listas); `Pagination` en catálogo, Descubrir, reseñas y listas | `GET /api/titulos?page=2&limit=12`; `/titulos` y `/descubrir` | #9, #11, #48, #49 |
| Panel de administración de sesiones y permisos | ✅ | `/admin/usuarios` ([`AdminUsers.tsx`](../frontend/src/pages/AdminUsers.tsx)): listar usuarios, cambiar roles, dar de baja; sesiones: [`sessions.routes.ts`](../backend/src/routes/sessions.routes.ts) y [`SessionManager.tsx`](../frontend/src/components/SessionManager.tsx) | Como admin: `/admin/usuarios` → "Sesiones" de un usuario → cerrar una | TP2 (usuarios y roles ⚠️), #22, #23 |
| Agente LLM integrado | ✅ | [`backend/src/agent/`](../backend/src/agent) (Groq con tool calling sobre los servicios) y [`Assistant.tsx`](../frontend/src/pages/Assistant.tsx) | `/asistente` con sesión (consume cupo de Groq: usar con moderación) | #31, #32, #55 |
| API documentada con Swagger 2.0 (totalidad de los endpoints) | ✅ | [`backend/src/docs/swagger.ts`](../backend/src/docs/swagger.ts); 55 rutas propias y 16 operaciones de Better Auth, verificadas contra el router real | <https://tp2-peliculas.onrender.com/api/docs> (sección *Autenticación* incluida) | #22, #40, #57 |
| Imágenes en almacenamiento externo (solo la URL en la base) | ✅ | Cloudflare R2: [`r2.ts`](../backend/src/lib/r2.ts), `POST /api/perfil/avatar` y `PUT /api/titulos/:id/poster` y `/backdrop` | `/perfil` → cámara (foto); `/admin` → título manual → subir póster | #24 a #27 |

⚠️ Google y el panel de usuarios y roles se construyeron en el TP2, antes del corte por PR (F0); no tienen un PR propio. Los otros cuatro opcionales sí (se verifican por la autoría de los PRs).

## 6. Procedimiento de corrección (en Chrome)

| Paso de la consigna | Cómo se cubre |
|---|---|
| 1. Entrar al front: la vista pública muestra datos de la base | `/` y `/titulos` (2.540 títulos) |
| 2. Registrar un usuario nuevo y verificar que recibe `user` | `/register`; `GET /api/auth/get-session` → `role: "user"` |
| 3. Login con datos erróneos: mensajes de error | `/login` con campos vacíos y con credenciales inválidas |
| 4. Login como `user`: no entra al panel | `/admin` vuelve a `/perfil` con "No tenés permisos" |
| 5. Login como `admin`: listado, alta, modificación y eliminación en cada modelo | `/admin` (títulos), `/admin/resenas`, `/admin/listas` |
| 6. Eliminación: modal (cancelar y confirmar), baja lógica y baja física | "Dar de baja" (ámbar) y "Eliminar definitivamente" (rojo) |
| 7. Logout con redirección al inicio; rutas privadas sin sesión → login | Menú del avatar → "Cerrar sesión"; `/admin` sin sesión |
| 8. Repo: calidad, README, `.env.example`, sin secretos, PRs con descripción y autoría | Secciones 4.1 y 4.2 de este documento |
| 9. Coloquio individual | Ver 4.6 |
| 10. Opcionales | Sección 5 de este documento |

## Causales de desaprobación

| Causal | Estado | Evidencia |
|---|---|---|
| Secretos versionados, incluso en commits viejos | ✅ no hay | Ver 4.1 |
| App no desplegada o autenticación no operativa en producción | ✅ | Ver 4.5 (verificar el ingreso a mano antes de enviar) |
| Base no NoSQL o código sin tipar | ✅ no aplica | MongoDB; TypeScript en backend (`strict: true`) y frontend (TypeScript 7, donde `strict` viene activado por defecto; el `tsconfig` no lo declara de forma explícita) |
| Reproducir el CRUD de clase con cambios nominales | ✅ no aplica | Tres modelos propios (títulos, calificaciones y listas) con reglas de negocio, permisos por dueño y moderación |
| No tener PRs propios / no explicar lo desarrollado | ✅ PRs propios · ⏳ coloquio | 57 PRs de `I-Carignano` (más este) |

## Entrega por correo (consigna §7)

| Campo | Valor |
|---|---|
| Para | tomas.ariaskarle@uai.edu.ar |
| CC | tomas.arias2001@gmail.com |
| Asunto | `TP Final MDW TM - Carignano Ignacio` |
| Cuerpo | Nombre y apellido · link al repo (<https://github.com/I-Carignano/CineBox>) · URL del frontend (<https://tp2-peliculas.onrender.com>) · usuarios de prueba con contraseña (un `admin` y un `user`) · modelos (Títulos, Calificaciones y Listas) y opcionales implementados |

Lista de verificación previa: registro, ingreso y cierre de sesión en producción (⏳ a repetir a mano) · un usuario nuevo recibe `user` (⏳) · el admin crea, modifica y elimina en los tres modelos (⏳) · el `user` recibe 403 al escribir en lo que no le corresponde y no accede al panel (⏳) · todos los cambios entraron por PR con descripción (✅) · `git log --all -- "*.env"` sin resultados (✅).
