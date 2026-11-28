// Migración F3 (npm run migrate:titulos): copia cada Movie del TP2 a la colección de Title.
// - Cada Title conserva el MISMO _id que su Movie: así es idempotente (si ya existe un Title con ese _id, se
//   saltea) y los links viejos /peliculas/:id siguen sirviendo como /titulos/:id.
// - type "movie", source "manual", tmdbId null. Mapeo: synopsis → overview, durationMinutes → runtimeMinutes,
//   genre → genres[genre], director → directors[director], rating → tmdbRating (0–10, informativo).
//   Se conservan posterUrl, releaseDate, createdBy, la baja lógica (active / deletedAt) y las fechas de creación.
// - `available` ("disponible") NO se migra: en Title no existe, todo título es del catálogo para calificar.
// - No borra ni modifica la colección vieja de películas (/api/peliculas sigue andando hasta el PR del front).
// Para la base de producción: MONGODB_URI="<uri de prod>" npm run migrate:titulos (la URI solo en la terminal).
import "dotenv/config";
import mongoose, { Types } from "mongoose";
import { connectMongoDB, disconnectMongoDB } from "../src/config/db.js";
import Movie, { IMovie } from "../src/models/Movie.js";
import Title from "../src/models/Title.js";

// Documento crudo (lean): sin los defaults de Mongoose, así se ve si `active` existía o no.
type LegacyMovie = Omit<IMovie, "active" | "deletedAt"> & {
  _id: Types.ObjectId;
  active?: boolean;
  deletedAt?: Date | null;
  createdAt?: Date;
  updatedAt?: Date;
};

async function migrate(): Promise<void> {
  await connectMongoDB();
  // Solo el nombre de la base (nunca la URI): sirve para confirmar si se está migrando dev o prod.
  console.log(`[migrar] base de datos: ${mongoose.connection.name}`);

  // Crea los índices de Title (incluido el único parcial de type + tmdbId) antes de insertar.
  await Title.init();

  const movies = await Movie.find().lean<LegacyMovie[]>();
  const alreadyMigrated = new Set(
    (await Title.find({ _id: { $in: movies.map((movie) => movie._id) } }, { _id: 1 }).lean()).map((title) =>
      String(title._id)
    )
  );

  let migrated = 0;
  let skipped = 0;
  let failed = 0;

  for (const movie of movies) {
    if (alreadyMigrated.has(String(movie._id))) {
      skipped++;
      continue;
    }

    const title = new Title({
      _id: movie._id,
      type: "movie",
      source: "manual",
      title: movie.title,
      overview: movie.synopsis,
      releaseDate: movie.releaseDate,
      runtimeMinutes: movie.durationMinutes,
      genres: [movie.genre],
      directors: movie.director ? [movie.director] : [],
      posterUrl: movie.posterUrl,
      tmdbId: null,
      tmdbRating: movie.rating,
      featured: false,
      // Las películas de antes de F1 no tienen `active`: cuentan como activas (igual que en /api/peliculas).
      active: movie.active !== false,
      deletedAt: movie.deletedAt ?? null,
      createdBy: movie.createdBy,
      createdAt: movie.createdAt,
      updatedAt: movie.updatedAt,
    });

    try {
      // timestamps: false → se conservan createdAt / updatedAt de la película original.
      await title.save({ timestamps: false });
      migrated++;
    } catch (error) {
      failed++;
      const reason = error instanceof Error ? error.message : String(error);
      console.error(`[migrar] no se pudo migrar "${movie.title}" (${movie._id}): ${reason}`);
    }
  }

  console.log(
    `[migrar] películas encontradas: ${movies.length} · migradas: ${migrated} · salteadas (ya estaban): ${skipped}` +
      (failed > 0 ? ` · con error: ${failed}` : "")
  );
  if (failed > 0) process.exitCode = 1;
}

migrate()
  .catch((error: unknown) => {
    console.error("[migrar] falló:", error);
    process.exitCode = 1;
  })
  .finally(() => disconnectMongoDB());
