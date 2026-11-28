// Vincular con TMDB (npm run link:tmdb): busca en TMDB cada título "manual" sin tmdbId (las películas migradas del
// TP2) por título y año. Si hay un match claro, le pone el tmdbId, lo pasa a source "tmdb" y lo completa con los
// datos de TMDB, conservando el _id, featured, active, deletedAt y createdBy.
// - Match claro: mismo año ±1 y título normalizado igual, o el primer resultado con popularidad alta (≥ 1000 votos).
// - Si otro título ya tiene ese (type, tmdbId), no se toca nada y se loguea como conflicto (se resuelve a mano).
// - Idempotente: los ya vinculados dejan de ser "manual sin tmdbId" y no se vuelven a procesar.
// Uso: npm run link:tmdb -- --dry-run   (solo muestra qué haría)   ·   npm run link:tmdb   (aplica)
// Para producción: MONGODB_URI="<uri de prod>" npm run link:tmdb (la URI solo en la terminal).
import "dotenv/config";
import mongoose from "mongoose";
import { connectMongoDB, disconnectMongoDB } from "../src/config/db.js";
import Title from "../src/models/Title.js";
import { findTmdbMatch, linkManualTitle } from "../src/services/tmdb.service.js";

const label = (title: string, year: number | null | undefined) => `"${title}" (${year ?? "s/año"})`;

async function run(): Promise<void> {
  const dryRun = process.argv.includes("--dry-run");

  await connectMongoDB();
  // Solo el nombre de la base (nunca la URI ni el token).
  console.log(`[vincular] base de datos: ${mongoose.connection.name}${dryRun ? " · DRY RUN: no se guarda nada" : ""}`);

  const titles = await Title.find({ source: "manual", tmdbId: null }).sort({ title: 1 });
  console.log(`[vincular] títulos manuales sin tmdbId: ${titles.length}`);

  let linked = 0;
  let noMatch = 0;
  let conflicts = 0;
  let failed = 0;

  for (const title of titles) {
    const local = label(title.title, title.releaseDate?.getUTCFullYear());
    try {
      const match = await findTmdbMatch(title);
      if (!match) {
        noMatch++;
        console.log(`[vincular] sin match: ${local}`);
        continue;
      }

      const target = `TMDB ${match.tmdbId} ${label(match.title, match.year)} [por ${match.reason}, ${match.language}]`;
      const result = await linkManualTitle(title, match.tmdbId, dryRun);
      if (result.status === "conflict") {
        conflicts++;
        console.log(`[vincular] conflicto: ${local} → ${target} ya es ${label(result.other.title, result.other.releaseDate?.getUTCFullYear())} (${result.other._id})`);
        continue;
      }

      linked++;
      console.log(`[vincular] ${dryRun ? "se vincularía" : "vinculado"}: ${local} → ${target}`);
    } catch (error) {
      failed++;
      console.error(`[vincular] error con ${local}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  console.log(
    `[vincular] ${dryRun ? "se vincularían" : "vinculados"}: ${linked} · sin match: ${noMatch} · conflictos: ${conflicts}` +
      (failed > 0 ? ` · con error: ${failed}` : "")
  );
  if (failed > 0) process.exitCode = 1;
}

run()
  .catch((error: unknown) => {
    console.error("[vincular] falló:", error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => disconnectMongoDB());
