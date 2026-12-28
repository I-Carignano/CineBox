# Modelos de datos

CineBox tiene tres modelos propios: **Títulos**, **Calificaciones** y **Listas**. Los usuarios, sesiones y cuentas los maneja Better Auth y no cuentan como modelos propios. Los endpoints de cada uno están en [`ENDPOINTS.md`](ENDPOINTS.md).

**Relaciones:** una calificación pertenece a un usuario y a un título; una lista pertenece a un usuario y referencia a muchos títulos (`items.titleId`). Los usuarios (`userId`, `ownerId`) se identifican con el id de Better Auth.

```mermaid
erDiagram
    USUARIO ||--o{ CALIFICACION : "califica (userId)"
    USUARIO ||--o{ LISTA : "arma (ownerId)"
    TITULO ||--o{ CALIFICACION : "titleId"
    LISTA }o--o{ TITULO : "items.titleId"
```

Los tres modelos tienen **baja lógica** (`active` + `deletedAt`: se oculta de lo público y se puede restaurar) y **baja física** (eliminación definitiva).

## 1. Títulos (`/api/titulos`)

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
| `active` / `deletedAt` | booleano / fecha o vacío | baja lógica, igual que en los otros modelos |
| `createdAt` / `updatedAt` | fecha | automáticos |

## 2. Calificaciones (`/api/calificaciones`)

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

## 3. Listas (`/api/listas`)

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

Cada usuario crea, edita y borra solo las suyas. En la app, los títulos se eligen con un **selector de pósters** (pantalla completa, con búsqueda por título o título original, los filtros de Descubrir y varios títulos de una vez) desde "+ Agregar títulos". El admin modera solo las **públicas** ajenas (las oculta, las restaura o las borra para siempre) y no edita ninguna: lo privado es del usuario, así que las privadas ajenas no las ve ni las modera. Los títulos dados de baja no se muestran en las listas (vuelven si se restauran); si un título se borra para siempre, sale de todas las listas.
