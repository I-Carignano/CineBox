// Limpieza de una sola vez (npm run limpiar:dismissed, DF53): el campo `dismissed` de las calificaciones ya no existe.
// 1. Se lo saca a todas las calificaciones que lo tengan.
// 2. Borra las que quedan sin ninguna marca: sin La vi, Para ver, Me gusta, puntaje ni reseña (también las que ya
//    estaban vacías sin haber tenido nunca el campo en true).
// Se puede correr más de una vez: la segunda no encuentra nada. Usa la base de MONGODB_URI.
// Para producción, después del deploy: MONGODB_URI="<uri de prod>" npm run limpiar:dismissed (la URI solo en la terminal).
import "dotenv/config";
import mongoose from "mongoose";
import { connectMongoDB, disconnectMongoDB } from "../src/config/db.js";
import Rating from "../src/models/Rating.js";

// En Mongo, { campo: null } incluye a los documentos que no tienen el campo.
const WITHOUT_MARKS = {
  watched: { $ne: true },
  watchlist: { $ne: true },
  liked: { $ne: true },
  score: null,
  review: { $in: [null, ""] },
};

async function run(): Promise<void> {
  await connectMongoDB();
  // Solo el nombre de la base (nunca la URI).
  console.log(`[limpiar] base de datos: ${mongoose.connection.name}`);

  // Con el driver (Rating.collection): `dismissed` no está en el modelo y Mongoose descartaría el $unset.
  const { modifiedCount } = await Rating.collection.updateMany(
    { dismissed: { $exists: true } },
    { $unset: { dismissed: "" } }
  );
  const { deletedCount } = await Rating.collection.deleteMany(WITHOUT_MARKS);

  console.log(`[limpiar] calificaciones a las que se les sacó dismissed: ${modifiedCount}`);
  console.log(`[limpiar] calificaciones borradas por quedar sin ninguna marca: ${deletedCount}`);
}

run()
  .catch((error: unknown) => {
    console.error("[limpiar] falló:", error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(disconnectMongoDB);
