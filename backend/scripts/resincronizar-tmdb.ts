// Resincronización con TMDB (npm run resync:tmdb): vuelve a traer de TMDB todos los títulos con source "tmdb" y
// los actualiza con el mismo upsert del import (syncTitle). Sirve para completar campos nuevos del modelo (ej.:
// fotos del reparto, idioma, países, cadenas) y refrescar puntajes, temporadas y plataformas.
// Uso: npm run resync:tmdb                 (todos)
//      npm run resync:tmdb -- --limit=20   (los primeros 20, para probar)
//      npm run resync:tmdb -- --type=series --limit=5   (solo series o solo películas: --type=movie)
// - Respeta featured, active, deletedAt y createdBy (el upsert no los pisa). Los "manual" no se tocan.
// - Incluye los dados de baja (siguen siendo del catálogo y se pueden restaurar).
// - De a 4 títulos a la vez. Un título que falla se cuenta y se loguea, pero no corta el resto; si TMDB ya no
//   lo tiene (404), se cuenta aparte y el título queda como estaba (no se borra nada).
// Para producción: MONGODB_URI="<uri de prod>" npm run resync:tmdb (la URI solo en la terminal).
import "dotenv/config";
import mongoose from "mongoose";
import { connectMongoDB, disconnectMongoDB } from "../src/config/db.js";
import Title from "../src/models/Title.js";
import { TITLE_TYPES, TitleType } from "../src/schemas/title.schema.js";
import { TmdbError } from "../src/services/tmdb.client.js";
import { runPool, syncTitle } from "../src/services/tmdb.service.js";

const CONCURRENCY = 4;
const PROGRESS_EVERY = 25;

interface Summary {
  updated: number;
  skipped: number; // pasaron a "manual" mientras corría
  notFound: number; // TMDB ya no los tiene (404)
  failed: number;
}

// --limit=N (entero positivo). Sin el flag, todos.
function readLimit(): number | undefined {
  const arg = process.argv.find((value) => value.startsWith("--limit="));
  if (!arg) return undefined;
  const value = Number(arg.slice("--limit=".length));
  if (!Number.isInteger(value) || value < 1) throw new Error("--limit tiene que ser un entero mayor a 0");
  return value;
}

// --type=movie|series. Sin el flag, los dos.
function readType(): TitleType | undefined {
  const arg = process.argv.find((value) => value.startsWith("--type="));
  if (!arg) return undefined;
  const value = TITLE_TYPES.find((type) => type === arg.slice("--type=".length));
  if (!value) throw new Error('--type tiene que ser "movie" o "series"');
  return value;
}

const counts = (summary: Summary) =>
  `actualizados ${summary.updated} · no están más en TMDB ${summary.notFound} · salteados ${summary.skipped} · fallidos ${summary.failed}`;

async function run(): Promise<void> {
  const limit = readLimit();
  const type = readType();
  await connectMongoDB();
  // Solo el nombre de la base (nunca la URI ni el token).
  console.log(`[resync] base de datos: ${mongoose.connection.name}`);

  // Solo lo necesario para pedirlos a TMDB; cada syncTitle vuelve a leer el documento justo antes de guardarlo,
  // así no se pisa nada que un admin haya cambiado mientras corre (ej.: destacar).
  const query = Title.find({ source: "tmdb", tmdbId: { $ne: null }, ...(type ? { type } : {}) }, { type: 1, tmdbId: 1 })
    .sort({ _id: 1 })
    .lean();
  if (limit) query.limit(limit);
  const jobs = (await query).map((title) => ({ type: title.type as TitleType, tmdbId: title.tmdbId as number }));
  const flags = [type && `--type=${type}`, limit && `--limit=${limit}`].filter(Boolean).join(" ");
  console.log(`[resync] ${jobs.length} títulos de TMDB para resincronizar${flags ? ` (${flags})` : ""}`);

  const startedAt = Date.now();
  const summary: Summary = { updated: 0, skipped: 0, notFound: 0, failed: 0 };
  let done = 0;

  await runPool(jobs, CONCURRENCY, async ({ type, tmdbId }) => {
    try {
      const { status } = await syncTitle(type, tmdbId);
      if (status === "skipped") summary.skipped++;
      else summary.updated++;
    } catch (error) {
      if (error instanceof TmdbError && error.status === 404) {
        summary.notFound++;
        console.warn(`[resync] TMDB ya no tiene ${type} ${tmdbId}: queda como estaba`);
      } else {
        summary.failed++;
        console.error(`[resync] no se pudo resincronizar ${type} ${tmdbId}: ${error instanceof Error ? error.message : error}`);
      }
    }
    done++;
    if (done % PROGRESS_EVERY === 0 || done === jobs.length) {
      console.log(`[resync] ${done}/${jobs.length} · ${counts(summary)}`);
    }
  });

  const seconds = (Date.now() - startedAt) / 1000;
  const perTitle = jobs.length ? seconds / jobs.length : 0;
  console.log(
    `[resync] listo en ${seconds.toFixed(1)} s (${perTitle.toFixed(2)} s por título) · ${counts(summary)}`
  );
  if (summary.failed > 0) process.exitCode = 1;
}

run()
  .catch((error: unknown) => {
    console.error("[resync] falló:", error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => disconnectMongoDB());
