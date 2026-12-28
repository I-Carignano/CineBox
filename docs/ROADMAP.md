# Hoja de ruta

Lo que **todavía no está hecho** en CineBox. Nada de esta lista existe hoy en la aplicación; la comunidad, por ejemplo, es de solo lectura. Las decisiones ya tomadas están en [`DECISIONES.md`](DECISIONES.md) y lo que sí funciona, en la [`SPEC.md`](SPEC.md).

## Parte social

La comunidad actual muestra el ranking de críticos, las listas destacadas, las reseñas recientes y los perfiles públicos, pero nadie puede interactuar con otros usuarios.

- **Seguir usuarios:** seguir y dejar de seguir desde el perfil público, con los contadores de seguidores y seguidos. Pide un modelo nuevo de relación (`Follow`: seguidor, seguido y fecha) y su baja al eliminar un usuario.
- **Buscar usuarios** por nombre o @usuario.
- **Actividad de los usuarios seguidos:** un feed con lo que calificaron, reseñaron y listaron, ordenado por fecha. Se arma con una consulta sobre las calificaciones y listas existentes; no necesita guardar eventos aparte.
- **Me gusta en reseñas y en listas**, con su contador, para que una reseña o lista valorada por otros suba en la comunidad.
- **Ranking por puntos:** hoy el nivel sale solo de los títulos vistos. Una versión con puntos (calificar, reseñar y armar listas públicas con peso distinto) es una alternativa a evaluar.

## Perfil

- **Perfil público con dirección propia** (`/u/:username`), con pestañas de actividad, vistas, para ver, me gusta, listas y reseñas.
- **Estadísticas** calculadas con *aggregation pipelines*: películas y series vistas, horas, vistas por mes, género, década, director y actor más vistos, mejor y peor calificada.
- Vista del perfil en grilla o carrusel y vínculos a redes personales.

## Cuenta y seguridad

- **Recuperación de contraseña** por email.
- **Verificación de email** al registrarse con correo y contraseña.

Las dos piden un proveedor de envío de correos, que hoy no está configurado.

## Calidad

- **Tests automatizados:** hoy las pruebas son scripts que se corren a mano contra una base de desarrollo (`npm run probar:*`). Falta una suite de pruebas de integración del backend (autenticación, permisos y los CRUD de los tres modelos) y de componentes del frontend.
- **Integración continua** con GitHub Actions: build, lint y tests en cada Pull Request.

## Catálogo

- **Sincronización programada con TMDB:** hoy el catálogo se completa con `npm run import:tmdb` y los puntajes y plataformas se refrescan con `npm run resync:tmdb`, ambos a mano. Falta una tarea programada que lo haga sola.
