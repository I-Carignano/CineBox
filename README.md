<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="frontend/public/brand/logo-cinebox-dark-bg.png" />
    <img src="frontend/public/brand/logo-cinebox-light-bg.png" alt="CineBox" width="360" />
  </picture>
</h1>

<p align="center">
  Aplicación web full stack para descubrir, calificar y organizar películas y series, con recomendaciones personales y un asistente conversacional que consulta el catálogo y las calificaciones y listas del propio usuario.
</p>

<p align="center">
  <a href="https://tp2-peliculas.onrender.com" title="Abrir la demo en vivo"><img src="docs/botones/demo.svg" alt="Ver demo" title="Abrir la demo en vivo" height="48"></a>&nbsp;
  <a href="https://tp2-peliculas.onrender.com/api/docs" title="Ver la documentación de la API"><img src="docs/botones/api.svg" alt="API en Swagger" title="Ver la documentación de la API" height="48"></a>&nbsp;
  <a href="LICENSE" title="Leer la licencia MIT"><img src="docs/botones/licencia.svg" alt="Licencia MIT" title="Leer la licencia MIT" height="48"></a>
</p>

<p align="center">
  <img src="https://skillicons.dev/icons?i=ts,react,vite,redux,tailwind,nodejs,express,mongodb&theme=dark" alt="TypeScript, React, Vite, Redux Toolkit, Tailwind CSS, Node.js, Express y MongoDB">
</p>

> La demo corre en el plan gratuito de Render: si nadie la usó en los últimos ~15 minutos, el backend está dormido y **la primera carga puede tardar cerca de 50 segundos**.

![Inicio de CineBox](docs/capturas/01-inicio.webp)

## Qué es CineBox

CineBox es un catálogo de películas y series con datos de TMDB guardados en una base propia. Cualquiera puede explorarlo sin cuenta; quien se registra marca lo que vio, puntúa y reseña, arma listas públicas o privadas y recibe recomendaciones. Un administrador gestiona el catálogo, las reseñas, las listas y los usuarios desde un panel.

Nació como trabajo final universitario individual (UAI, 2026) y sigue como proyecto personal.

## Lo más interesante

- **Asistente con *tool calling* sobre la base propia.** El backend le da al modelo (Groq) seis herramientas de solo lectura —buscar títulos, ver un detalle, mis calificaciones, mis listas, recomendar y títulos parecidos— que llaman a los mismos services que usa la API. El usuario sale siempre de la sesión, nunca de lo que diga el modelo, así que no puede leer datos de otra persona. Si el modelo principal agota su cupo (429), el pedido se reintenta con un modelo de respaldo.
- **Recomendaciones que explican el motivo.** El perfil de gustos se calcula sin LLM: pondera puntajes, "Me gusta", "Para ver", listas y reseñas, y las calificaciones bajas restan. Con eso se ordenan las recomendaciones y cada una trae su razón ("Porque te gustó…").
- **Modo deslizar.** Un póster por vez, con gestos y atajos de teclado, sin librerías de gestos. Cada marca es una calificación real, se puede deshacer y mejora el perfil de gustos.
- **¿Qué veo hoy?** Tres preguntas (tipo, ánimo y tiempo disponible) y hasta tres alternativas del catálogo. Funciona sin sesión; con sesión excluye lo ya visto.
- **Roles y permisos en el backend.** `user`, `admin` y `superadmin` se validan en cada ruta con middlewares y con el plugin `admin` de Better Auth; el frontend solo oculta lo que no corresponde. El administrador ve y cierra las sesiones de los usuarios con rol `user` (el superadmin, las de todos); de las listas privadas ajenas ve solo el nombre, el dueño y la cantidad de títulos, sin poder abrirlas, editarlas ni moderarlas.
- **Panel de administración con baja lógica y física.** Los tres modelos se pueden ocultar (restaurables) o eliminar definitivamente, cada acción con su endpoint y su modal de confirmación.

## Recorrido

### Sin cuenta

Catálogo con filtros por género, año y plataforma, detalle de cada título (reparto, temporadas, dónde verlo en Argentina), listas de la comunidad, reseñas, ranking de críticos y ¿Qué veo hoy?.

![Catálogo](docs/capturas/02-catalogo.webp)

![Detalle de un título](docs/capturas/03-detalle-titulo.webp)

El detalle reúne sinopsis, reparto, temporadas, puntaje de TMDB y las plataformas donde verlo en Argentina, además de las reseñas de la comunidad.

![Descubrir con filtros](docs/capturas/04-descubrir-filtros.webp)

Descubrir combina tipo, género y orden, y deja los filtros en la URL para poder compartir la búsqueda.

![¿Qué veo hoy?](docs/capturas/07-que-veo-hoy.webp)

![Comunidad](docs/capturas/18-comunidad.webp)

La comunidad muestra el ranking de críticos, las listas destacadas y las reseñas recientes. Cada usuario tiene un nivel (diez, de Espectador a Leyenda del cineclub) que sube con los títulos distintos que marcó como vistos.

![Listas de la comunidad](docs/capturas/08-listas-comunidad.webp)

### Con cuenta

Registro con email y contraseña, Google o GitHub. Se suman las marcas "La vi", "Me gusta" y "Para ver", el puntaje de 0,5 a 5 con reseña (y spoilers marcados), las listas propias, el perfil con foto, el modo deslizar y el asistente.

![Perfil](docs/capturas/12-perfil.webp)

El perfil muestra el nivel con su progreso, los contadores, la actividad reciente y las listas propias.

![Modo deslizar](docs/capturas/05-deslizar.webp)

El modo deslizar arma el mazo según los gustos del usuario y cada marca se guarda como calificación.

![Asistente](docs/capturas/06-asistente-vacio.webp)

El asistente responde sobre el catálogo y sobre lo que cada usuario calificó o guardó en sus listas; las preguntas sugeridas arrancan la conversación.

### Administrador

El panel (`/admin`) gestiona títulos (alta manual, importación desde TMDB, destacados), reseñas, listas y usuarios (roles, baja, sesiones abiertas). Un `user` que entra por URL vuelve a su perfil con un aviso, y el backend responde 403 aunque se llame a la API directamente.

<details>
<summary>Capturas del panel de administración</summary>

![Administrar títulos](docs/capturas/13-admin-titulos.webp)

![Administrar reseñas](docs/capturas/14-admin-resenas.webp)

![Administrar listas](docs/capturas/15-admin-listas.webp)

![Usuarios y roles](docs/capturas/16-admin-usuarios.webp)

![Selector de títulos con pósters](docs/capturas/17-admin-selector-titulos.webp)

En la captura de usuarios se reemplazaron los datos de las cuentas ajenas a la demo.

</details>

<details>
<summary>Documentación de la API (Swagger)</summary>

![Swagger UI](docs/capturas/11-swagger-docs.webp)

![Sección Autenticación de Swagger](docs/capturas/11-swagger-autenticacion.webp)

</details>

### Versión móvil

La interfaz es *mobile first*: en pantallas chicas el menú pasa a una barra inferior.

| Inicio | Catálogo | Detalle | Deslizar | Perfil | Ingreso | Comunidad |
|---|---|---|---|---|---|---|
| <img src="docs/capturas/mobile-01-inicio.webp" width="130" alt="Inicio en móvil"> | <img src="docs/capturas/mobile-02-catalogo.webp" width="130" alt="Catálogo en móvil"> | <img src="docs/capturas/mobile-03-detalle-titulo.webp" width="130" alt="Detalle en móvil"> | <img src="docs/capturas/mobile-05-deslizar.webp" width="130" alt="Modo deslizar en móvil"> | <img src="docs/capturas/mobile-12-perfil.webp" width="130" alt="Perfil en móvil"> | <img src="docs/capturas/mobile-10-login.webp" width="130" alt="Ingreso en móvil"> | <img src="docs/capturas/mobile-18-comunidad.webp" width="130" alt="Comunidad en móvil"> |

## Cómo probarlo

Todo lo público se explora sin cuenta en la [demo](https://tp2-peliculas.onrender.com). Para marcar títulos, reseñar, armar listas o usar el asistente hay que registrarse con email y contraseña, con Google o con GitHub. El panel de administración no tiene cuentas públicas: se muestra con las capturas de arriba.

## Stack y arquitectura

| Capa | Tecnología |
|---|---|
| Backend | Node 22, Express 5, TypeScript, Mongoose 9, Zod 4 |
| Autenticación | Better Auth 1.7: email y contraseña, GitHub y Google; plugins `admin` y `username` |
| Base de datos | MongoDB Atlas |
| Frontend | React 19, Vite 8, React Router 7, React Hook Form + Zod, Redux Toolkit (RTK Query) + axios, Tailwind CSS 4 |
| Servicios externos | TMDB (catálogo), Cloudflare R2 (fotos de perfil y póster y fondo de los títulos manuales, procesados con sharp), Groq (asistente) |
| Despliegue | Render: backend como Web Service y frontend como Static Site |

Monorepo con dos carpetas: `backend/` (API REST) y `frontend/` (SPA).

```mermaid
flowchart LR
    N[Navegador] --> F["Frontend<br/>React, Static Site"]
    F -- "/api/* (rewrite)" --> A["API Express<br/>Better Auth"]
    A --> M[(MongoDB Atlas)]
    A --> T[TMDB]
    A --> R[Cloudflare R2]
    A --> G[Groq]
```

El frontend llama siempre a `/api` en su mismo dominio: en local lo redirige el proxy de Vite y en producción, el rewrite de Render. Por eso no hace falta CORS y la cookie de sesión es del mismo origen. Las claves de TMDB, R2 y Groq viven solo en el backend.

**Capas del backend:**

```
routes ─▶ middlewares ─▶ controllers ─▶ services ─▶ models (Mongoose) ─▶ MongoDB
          sesión (401)     capa HTTP      lógica de     esquemas y
          rol (403)                       negocio       validación
          Zod (400)
```

- **routes** asocian método y ruta con sus middlewares y su controlador.
- **middlewares** validan sesión, rol y datos (Zod). Los errores salen con un formato único, `{ success: false, error: { message, details? } }`, y los 500 no exponen detalles.
- **controllers** leen la solicitud y responden con el código que corresponde.
- **services** hacen filtros, paginación, recomendaciones y acceso a la base, sin conocer HTTP.
- **models** son los esquemas de Mongoose.

**Frontend:** la sesión sale únicamente de `useSession()`; los datos del servidor, de RTK Query; los formularios, de React Hook Form con esquemas Zod. Las pantallas pesadas (Descubrir, asistente y administración) se cargan bajo demanda.

**Modelos.** Hay tres modelos propios; usuarios, sesiones y cuentas los maneja Better Auth. Los campos de cada uno están en [`docs/MODELOS.md`](docs/MODELOS.md).

```mermaid
erDiagram
    USUARIO ||--o{ CALIFICACION : "califica (userId)"
    USUARIO ||--o{ LISTA : "arma (ownerId)"
    TITULO ||--o{ CALIFICACION : "titleId"
    LISTA }o--o{ TITULO : "items.titleId"
```

## Decisiones técnicas

- **Catálogo propio en vez de consultar TMDB en cada pedido.** Los títulos se guardan en MongoDB. Así los filtros, el orden y las recomendaciones corren sobre la base, la app sigue andando si TMDB falla y el asistente consulta los mismos datos con las mismas funciones que la API.
- **Asistente sin LangChain.** El ciclo de *tool calling* (hasta cinco vueltas, historial recortado, 20 pedidos por minuto por usuario) es un `fetch` a Groq con herramientas que son funciones sobre los services propios. Hay menos código que entender y ninguna dependencia que esconda qué se le manda al modelo.
- **Recomendaciones calculadas, no generadas.** El perfil de gustos se deriva de las calificaciones con pesos fijos, sin LLM. Es barato, determinístico, se puede explicar ("Porque te gustó X") y no gasta el cupo del asistente.
- **Sesión por cookie del mismo origen.** El rewrite de Render hace que front y API compartan dominio: no hay CORS, el token de sesión viaja en una cookie httpOnly que JavaScript no puede leer, y los endpoints de Better Auth que exponen tokens de sesión están bloqueados en favor de `/api/sesiones`.
- **Dos tipos de baja.** La baja lógica (`active: false` + `deletedAt`) oculta sin perder datos y permite restaurar; la física elimina. Separarlas evita borrar por error y deja moderar sin destruir contenido.
- **Permisos en el backend.** El frontend nunca es la barrera: cada ruta valida rol y propiedad del recurso, y el contenido de las listas privadas queda fuera del alcance incluso del administrador (de ellas solo ve nombre, dueño y cantidad de títulos).

El registro completo de decisiones está en [`docs/DECISIONES.md`](docs/DECISIONES.md).

## Instalación local

**Requisitos:** Node.js 22, npm, una base MongoDB (un cluster gratuito de Atlas alcanza), una OAuth App de GitHub (el backend la exige al arrancar) y un token de lectura de TMDB para importar el catálogo.

Se usan dos terminales, una por carpeta:

```bash
# Terminal 1: backend
cd backend
cp .env.example .env      # completar las variables mínimas (abajo)
npm install
npm run seed              # usuarios de prueba y datos de ejemplo (repetible)
npm run import:tmdb       # trae el catálogo de TMDB
npm run dev               # API en http://localhost:3000

# Terminal 2: frontend
cd frontend
npm install
npm run dev               # aplicación en http://localhost:5173
```

Variables mínimas de `backend/.env`: `MONGODB_URI`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL` (`http://localhost:5173`), `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` y `TMDB_TOKEN`. El resto es opcional: Google, R2 (sin él, la foto de perfil responde 503) y Groq (sin él, el asistente responde 503). Las cuentas que crea `npm run seed` salen de las variables `SEED_*` de tu propio `.env`; no hay cuentas fijas. El frontend no usa variables de entorno.

Otros comandos: `npm run build` (backend y frontend), `npm start` (backend compilado) y `npm run lint` (frontend). Todas las variables y los scripts están en [`docs/CONFIGURACION.md`](docs/CONFIGURACION.md).

## Limitaciones conocidas

- **Hosting gratuito:** el backend de la demo se duerme tras unos minutos sin uso y la primera carga tarda.
- **Cupo del asistente:** usa el plan gratuito de Groq, con límites por minuto y por día. El modelo de respaldo lo amortigua, pero puede responder que no está disponible.
- **Catálogo con mantenimiento manual:** los títulos que faltan se importan solos al abrir un estreno, una tendencia o un detalle por id de TMDB, pero el catálogo base (`npm run import:tmdb`) y la actualización de puntajes y plataformas (`npm run resync:tmdb`) se corren a mano.
- **Sin tests automatizados:** se verificó con scripts manuales (`npm run probar:*`) y a mano; no hay suite ni integración continua.
- **Sin verificación de email ni recuperación de contraseña:** la cuenta se crea con cualquier email y, si se olvida la contraseña, no hay forma de recuperarla desde la app.
- **Comunidad de solo lectura:** se pueden ver el ranking, las listas y las reseñas de otros, pero no seguirlos ni reaccionar.

## Próximos pasos

Nada de esto está hecho todavía; el detalle está en [`docs/ROADMAP.md`](docs/ROADMAP.md).

- Seguir a otros usuarios.
- "Me gusta" en reseñas y listas.
- Actividad de los usuarios seguidos.
- Tests automatizados.
- Recuperación de contraseña.

## Documentación

- [`docs/SPEC.md`](docs/SPEC.md): especificación técnica vigente.
- [`docs/DECISIONES.md`](docs/DECISIONES.md): decisiones y su motivo.
- [`docs/MODELOS.md`](docs/MODELOS.md): campos y reglas de los tres modelos.
- [`docs/ENDPOINTS.md`](docs/ENDPOINTS.md): referencia de la API.
- [`docs/PERMISOS.md`](docs/PERMISOS.md): matriz de roles.
- [`docs/CONFIGURACION.md`](docs/CONFIGURACION.md): variables de entorno, Cloudflare R2 y scripts.
- [`docs/DISENO.md`](docs/DISENO.md): paleta, componentes y pantallas.
- [`docs/DEPLOY.md`](docs/DEPLOY.md): despliegue en Render.
- [`docs/ROADMAP.md`](docs/ROADMAP.md): lo que falta.

## Créditos

<a href="https://www.themoviedb.org/"><img src="https://www.themoviedb.org/assets/2/v4/logos/v2/blue_short-8e7b30f73a4020692ccca9c88bafe5dcb6f8a62a4c6bc55cd9ba82bb2cd95f6c.svg" alt="TMDB" height="16"></a>

This product uses the TMDB API but is not endorsed or certified by TMDB. Datos e imágenes de películas y series: [The Movie Database (TMDB)](https://www.themoviedb.org/).

La interfaz toma como referencia apps como Letterboxd y Glynbox.

Autor: [Ignacio Carignano](https://github.com/I-Carignano).

## Licencia

El código se distribuye bajo la licencia MIT; el texto completo está en [`LICENSE`](LICENSE). La licencia cubre el código del proyecto, no los datos ni las imágenes de TMDB (pósters, fondos, fotos del reparto y puntajes), que pertenecen a sus dueños y se usan según los términos de TMDB.
