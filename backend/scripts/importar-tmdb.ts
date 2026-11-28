// Import de TMDB (npm run import:tmdb): trae las películas y series más populares y las guarda como títulos.
// Uso: npm run import:tmdb -- --movies=2000 --series=500   (esos son los valores por defecto, DF13)
// - Upsert por (type, tmdbId): si ya está, actualiza los datos de TMDB sin tocar featured, active, deletedAt
//   ni createdBy; los títulos "manual" no se tocan. Se puede repetir sin duplicar.
// - Un título que falla se cuenta y se loguea, pero no corta el import.
// Para producción: MONGODB_URI="<uri de prod>" npm run import:tmdb (la URI solo en la terminal).
import "dotenv/config";
import mongoose from "mongoose";
import { connectMongoDB, disconnectMongoDB } from "../src/config/db.js";
import Title from "../src/models/Title.js";
import { importPopular, ImportSummary } from "../src/services/tmdb.service.js";

// 500 páginas de 20: lo máximo que devuelve /popular de TMDB.
const MAX_PER_TYPE = 10_000;
const PROGRESS_EVERY = 25;

function readFlag(name: string, fallback: number): number {
  const arg = process.argv.find((value) => value.startsWith(`--${name}=`));
  if (!arg) return fallback;
  const value = Number(arg.slice(name.length + 3));
  if (!Number.isInteger(value) || value < 0 || value > MAX_PER_TYPE) {
    throw new Error(`--${name} tiene que ser un entero entre 0 y ${MAX_PER_TYPE}`);
  }
  return value;
}

const counts = (summary: ImportSummary) =>
  `creados ${summary.created} · actualizados ${summary.updated} · salteados (manuales) ${summary.skipped} · fallidos ${summary.failed}`;

async function run(): Promise<void> {
  const movies = readFlag("movies", 2000);
  const series = readFlag("series", 500);

  await connectMongoDB();
  // Solo el nombre de la base (nunca la URI ni el token).
  console.log(`[tmdb] base de datos: ${mongoose.connection.name} · pidiendo ${movies} películas y ${series} series`);
  await Title.init();

  const summary = await importPopular({ movies, series }, (done, total, partial) => {
    if (done % PROGRESS_EVERY === 0 || done === total) console.log(`[tmdb] ${done}/${total} · ${counts(partial)}`);
  });

  console.log(
    `[tmdb] listo en ${summary.seconds} s · encontrados ${summary.found.movies} películas y ${summary.found.series} series · ${counts(summary)}`
  );
  if (summary.failed > 0) process.exitCode = 1;
}

run()
  .catch((error: unknown) => {
    console.error("[tmdb] falló:", error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => disconnectMongoDB());
