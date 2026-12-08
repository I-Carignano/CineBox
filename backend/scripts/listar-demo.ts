// Lista los usuarios demo (npm run listar:demo, DF80). SOLO LECTURA: no escribe nada y NUNCA imprime contraseñas (ni
// siquiera lee SEED_DEMO_PASSWORD; la contraseña es la que se usó al sembrar con npm run seed:comunidad).
// Sirve para elegir con qué usuario entrar y ver cada nivel: primero un usuario por nivel (el que menos títulos vistos
// tiene dentro del nivel) y después el resto. Los usuarios demo se reconocen por el email "@demo.cinebox.local".
// Producción: MONGODB_URI="<uri de prod>" npm run listar:demo (la URI solo en la terminal).
import "dotenv/config";
import mongoose from "mongoose";
import { connectMongoDB, disconnectMongoDB } from "../src/config/db.js";
import { LEVELS, getProfileCounts, levelFor } from "../src/services/profile.service.js";

const DEMO_DOMAIN = "demo.cinebox.local";

interface Row {
  level: string;
  levelFrom: number;
  username: string;
  email: string;
  watched: number;
}

const pad = (text: string, width: number) => text.padEnd(width);

function printTable(rows: Row[]): void {
  const widths = {
    level: Math.max(5, ...rows.map((r) => r.level.length)),
    username: Math.max(8, ...rows.map((r) => r.username.length + 1)),
    email: Math.max(5, ...rows.map((r) => r.email.length)),
  };
  console.log(
    `  ${pad("Nivel", widths.level)}  ${pad("@usuario", widths.username)}  ${pad("Email", widths.email)}  Vistos`,
  );
  console.log(`  ${"-".repeat(widths.level + widths.username + widths.email + 14)}`);
  for (const row of rows) {
    console.log(
      `  ${pad(row.level, widths.level)}  ${pad(`@${row.username}`, widths.username)}  ${pad(row.email, widths.email)}  ${String(row.watched).padStart(6)}`,
    );
  }
}

async function run(): Promise<void> {
  await connectMongoDB();
  // Solo el nombre de la base (nunca la URI).
  console.log(`[listar:demo] base de datos: ${mongoose.connection.name}`);

  const docs = await mongoose.connection
    .collection("user")
    .find({ email: { $regex: `@${DEMO_DOMAIN.replace(/\./g, "\.")}$`, $options: "i" } })
    .project({ email: 1, username: 1 })
    .toArray();
  if (!docs.length) {
    console.log("[listar:demo] no hay usuarios demo: corré npm run seed:comunidad");
    return;
  }

  const rows: Row[] = [];
  for (const doc of docs) {
    const watched = (await getProfileCounts(String(doc._id))).watched;
    const level = levelFor(watched);
    rows.push({
      level: level.name,
      levelFrom: LEVELS.find((l) => l.key === level.key)?.from ?? 0,
      username: String(doc.username ?? String(doc.email).split("@")[0]),
      email: String(doc.email),
      watched,
    });
  }
  rows.sort(
    (a, b) =>
      a.levelFrom - b.levelFrom || a.watched - b.watched || a.username.localeCompare(b.username),
  );

  // El primero de cada nivel, en orden de nivel; el resto, en el mismo orden.
  const firsts: Row[] = [];
  const rest: Row[] = [];
  const seen = new Set<string>();
  for (const row of rows) {
    if (seen.has(row.level)) rest.push(row);
    else {
      seen.add(row.level);
      firsts.push(row);
    }
  }

  console.log(`\n[listar:demo] un usuario por nivel (para recorrer los 10 íconos):`);
  printTable(firsts);
  const missing = LEVELS.filter((l) => !seen.has(l.name)).map((l) => l.name);
  if (missing.length) console.log(`  (sin usuario demo en: ${missing.join(", ")})`);
  if (rest.length) {
    console.log(`\n[listar:demo] el resto:`);
    printTable(rest);
  }
  console.log(
    `\n[listar:demo] ${rows.length} usuarios demo en total. La contraseña es la SEED_DEMO_PASSWORD con la que se sembraron.`,
  );
}

run()
  .then(async () => {
    await disconnectMongoDB();
    process.exit(0);
  })
  .catch(async (error: unknown) => {
    console.error("[listar:demo] falló:", error instanceof Error ? error.message : error);
    await disconnectMongoDB().catch(() => undefined);
    process.exit(1);
  });
