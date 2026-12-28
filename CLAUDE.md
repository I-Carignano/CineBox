# CLAUDE.md — CineBox

Guía técnica para quien trabaje en este repositorio con Claude Code (u otra herramienta): convenciones, seguridad y dónde está cada decisión. Las preferencias personales de trabajo van en `CLAUDE.local.md`, que no se versiona.

## Fuentes de verdad

1. `docs/SPEC.md`: decisiones técnicas vigentes (modelos, endpoints, formato de errores, rutas del frontend). Se actualiza con cada cambio.
2. `docs/DECISIONES.md`: registro de decisiones y el porqué de cada una.
3. `docs/DISENO.md`: paleta, componentes y pantallas.
4. `docs/MODELOS.md`, `docs/ENDPOINTS.md`, `docs/PERMISOS.md` y `docs/CONFIGURACION.md`: referencia de datos, API, roles y variables de entorno.
5. `docs/ROADMAP.md`: lo que todavía no está hecho.

El asistente de la app **no** usa LangChain: el backend llama a la API de Groq directamente con `fetch` y *tool calling* sobre los services propios.

Cuando cambie una decisión, se actualiza `docs/SPEC.md` (y `docs/DECISIONES.md`) en el mismo paso.

## Forma de trabajo

- `main` está protegida: **todo entra por Pull Request**. No se trabaja sobre `main`.
- Un tema por PR, en su propia rama. Los modelos van en PRs separados de backend y frontend.
- Commits chicos, con prefijo `feat:`, `fix:`, `docs:`, `chore:`, `refactor:`, `style:` o `test:` y scope `(backend)`, `(frontend)`, `(auth)`, `(deploy)` o `(agent)`.
- La descripción del PR sigue `.github/pull_request_template.md` y tiene que **coincidir** con lo que hace el diff.
- Antes de dar algo por terminado: `npm run build` (backend y frontend) sin errores y `npm run lint` en el frontend.
- No se agregan dependencias fuera de las de la SPEC sin consultarlo.

## Seguridad: no negociable

- **Nunca** se escriben valores reales en archivos versionados: URIs de Mongo con credenciales, `BETTER_AUTH_SECRET`, client secrets de OAuth, token de TMDB, API key del LLM, credenciales de R2.
- `.env` nunca se commitea. Si hace falta una variable nueva, se suma vacía a `backend/.env.example` en el mismo PR y se documenta en `docs/CONFIGURACION.md`.
- Si se detecta un secreto en un archivo o en el historial, se frena todo y se avisa.
- Errores 500: el detalle va a `console.error`, nunca al cliente. Las claves de terceros (TMDB, LLM, R2) se usan **solo en el backend**.
- Los scripts que escriben en la base imprimen primero el nombre de la base y no se corren contra producción sin una prueba previa (`--dry-run` cuando existe).

## Convenciones de código

- Identificadores en inglés; comentarios y mensajes al usuario en español rioplatense claro ("No tenés permisos…"); un comentario de propósito al principio de cada archivo.
- Backend en capas: routes → middlewares → controllers → services → models. Imports ESM con `.js`.
- TypeScript `strict`, sin `any` (si hace falta, `unknown` + type guard).
- Recursos públicos en español y plural, sin `/v1`: `/api/titulos`, `/api/calificaciones`, `/api/listas`.
- Formato de error único (ver SPEC). Códigos: 201, 204, 400, 401, 403, 404.
- **Baja lógica** = `active: false` + `deletedAt` (restaurable, oculta en lo público). **Baja física** = eliminación definitiva. Las dos con su endpoint y su modal de confirmación.
- Express 5: `req.query` es de solo lectura; la query validada va en `res.locals.query`. Zod estricto, sin `.default()` en los schemas de crear o editar.
- Frontend: la sesión sale **solo** de `useSession()`; los datos, de RTK Query; los formularios, de React Hook Form + Zod con `noValidate`. Axios con `baseURL: "/api"`.
- UI: Tailwind v4 con los tokens de `docs/DISENO.md`, mobile-first, con estados de carga, vacío y error en cada pantalla, y accesible.

## README

El `README.md` es la presentación pública del proyecto. Tiene que mantenerse sincronizado con la app (capturas, stack, limitaciones) y **no** publicar cuentas ni contraseñas. El detalle (modelos, endpoints, permisos, variables) vive en `docs/`.
