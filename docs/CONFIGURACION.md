# Configuración

Variables de entorno, scripts del backend y guía de Cloudflare R2. La instalación local paso a paso está en el [README](../README.md#instalación-local).

## Scripts del backend

Todos se ejecutan en `backend/` y usan la base de `MONGODB_URI`. Para correrlos contra producción se antepone la variable en la terminal, sin guardarla en archivos: `MONGODB_URI="<uri de prod>" npm run <script>`.

| Comando | Qué hace |
|---|---|
| `npm run seed` | Crea los usuarios de prueba (superadmin, admin y user, con los emails y contraseñas de tu `.env`) y datos de ejemplo. Se puede repetir sin duplicar. |
| `npm run seed:demo` | Suma 6 listas públicas temáticas y 15 reseñas a nombre de los usuarios de prueba que ya existen (no crea usuarios ni cambia contraseñas). Idempotente. Imprime el nombre de la base y espera 5 segundos antes de escribir. `-- --dry-run` solo muestra qué haría. |
| `npm run seed:comunidad` | Suma 21 usuarios demo (rol `user`, email `@demo.cinebox.local`, uno o más en cada uno de los 10 niveles si hay títulos suficientes) con calificaciones, reseñas y listas públicas hasta completar 10 en total, para que la comunidad no se vea vacía. Requiere `SEED_DEMO_PASSWORD`. Idempotente; `-- --dry-run` muestra qué haría y `-- --reset` borra solo los datos de esos usuarios y los recrea. |
| `npm run import:tmdb` | Trae las películas y series más populares de TMDB (`-- --movies=40 --series=20` para una prueba chica). Actualiza sin tocar destacado, baja ni autor. |
| `npm run resync:tmdb` | Vuelve a traer de TMDB los títulos importados para completar campos nuevos (ej.: los títulos alternativos con los que se los busca por nombre) y refrescar puntajes y plataformas (`-- --limit=N`, `-- --type=movie\|series`). |
| `npm run migrate:titulos` | Migración única de la primera versión de CineBox (solo películas): copia las películas de la colección anterior a la de títulos. Se puede repetir. |
| `npm run link:tmdb` | Vincula con TMDB los títulos cargados a mano (`-- --dry-run` para ver antes). |
| `npm run listar:demo` | Solo lectura: tabla con nivel, @usuario, email y títulos vistos de los usuarios demo, un usuario por nivel primero; sirve para elegir con cuál entrar a ver cada ícono. No imprime contraseñas. |
| `npm run limpiar:dismissed` | Limpieza única del campo `dismissed` de las calificaciones. |

## Variables de entorno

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
| `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` | Usuario admin que crea `npm run seed` | A elección: las cuentas del seed salen de tu `.env` |
| `SEED_USER_EMAIL` / `SEED_USER_PASSWORD` | Usuario común que crea el seed | A elección |
| `SEED_SUPERADMIN_EMAIL` / `SEED_SUPERADMIN_PASSWORD` | Superadmin que crea el seed | A elección |
| `SEED_DEMO_PASSWORD` | Contraseña común de los usuarios demo que crea `npm run seed:comunidad` (8 caracteres o más) | A elección; solo en el `.env` o en la terminal |
| `R2_ACCOUNT_ID` | Cuenta de Cloudflare (arma el endpoint `https://<id>.r2.cloudflarestorage.com`) | Cloudflare → *R2* → *Overview*: "Account ID" |
| `R2_ACCESS_KEY_ID` / `R2_SECRET_ACCESS_KEY` | Claves del token de R2 (solo backend, nunca se loguean) | Cloudflare → *R2* → *Manage R2 API Tokens* → *Create API token* (ver abajo) |
| `R2_BUCKET` | Bucket donde se guardan las fotos | El nombre del bucket que creaste |
| `R2_PUBLIC_URL` | URL pública del bucket, sin `/` al final: es la que se guarda en la base | Bucket → *Settings* → *Public access* → *R2.dev subdomain* (o un dominio propio) |
| `GROQ_API_KEY` | Asistente (solo backend, nunca se loguea). Si falta, `/api/agente/chat` responde 503 y el resto anda | console.groq.com → *API Keys* |
| `GROQ_MODEL` | Modelo del asistente. Vacío: `openai/gpt-oss-20b` | console.groq.com → *Models* (tiene que admitir *tool use*) |
| `GROQ_FALLBACK_MODEL` | Modelo de respaldo (opcional): si el principal da 429 (límite por minuto o por día), el mismo pedido va una vez a este, que tiene su propio cupo. Vacío: sin respaldo (se espera el `retry-after`). Sugerido: `openai/gpt-oss-120b` | console.groq.com → *Models* (con *tool use*; tiene que estar habilitado en la cuenta) |

## Cloudflare R2

**Cómo configurar Cloudflare R2** (imágenes de perfil y de títulos). Sin estas variables la app anda igual, pero subir una foto responde 503.

1. Cloudflare → *R2 Object Storage* → *Create bucket* (por ejemplo, `cinebox-imagenes`). Ese nombre va en `R2_BUCKET`.
2. En el bucket → *Settings* → *Public access* → habilitar el *R2.dev subdomain*. La URL que muestra (`https://pub-….r2.dev`) va en `R2_PUBLIC_URL`.
3. *R2* → *Manage R2 API Tokens* → *Create API token*: permiso **Object Read & Write**, aplicado **solo a ese bucket**. Copiar *Access Key ID* y *Secret Access Key* (el secret se ve una sola vez) a `R2_ACCESS_KEY_ID` y `R2_SECRET_ACCESS_KEY`.
4. El *Account ID* (en la página de R2) va en `R2_ACCOUNT_ID`.
5. Las mismas 5 variables se cargan en Render (Web Service del backend → *Environment*). Al arrancar, si falta alguna, el log dice cuál (solo el nombre).
