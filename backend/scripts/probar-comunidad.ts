// Prueba de la Comunidad (npm run probar:comunidad, DF72), contra peliculas-dev y SIN RED: no llama a Groq ni a TMDB.
// Levanta la API en un puerto libre (mismo router y mismo manejo de errores que server.ts) y le pega por HTTP.
// Para poder probar usuarios dados de baja, eliminados, listas privadas y títulos inactivos, inserta unos pocos documentos
// MARCADOS (campo test72 o prefijo "__test72__") en las colecciones que ya existen (user, ratings, lists, titles) y los
// borra al terminar (también al empezar, por si una corrida anterior se cortó). No crea bases ni colecciones: lo
// comprueba al final. Falla (exit 1) si alguna regla no se cumple.
import "dotenv/config";
import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import express from "express";
import mongoose, { Types } from "mongoose";
import { connectMongoDB, disconnectMongoDB } from "../src/config/db.js";
import { errorHandler } from "../src/middlewares/error-handler.js";
import List from "../src/models/List.js";
import Rating from "../src/models/Rating.js";
import Title from "../src/models/Title.js";
import apiRouter from "../src/routes/index.js";
import { REVIEW_TEXT_MAX, listCritics } from "../src/services/community.service.js";
import { LEVELS } from "../src/services/profile.service.js";

const ok = (message: string) => console.log(`  ✔ ${message}`);
const section = (name: string) => console.log(`\n${name}`);
const TAG = "__test72__";
const DAY = 24 * 60 * 60 * 1000;

const oid = () => new Types.ObjectId();
const users = {
  active: oid(), // usuario común, con nivel Espectador curioso (10 títulos vistos)
  banned: oid(), // dado de baja (ban sin vencimiento)
  expired: oid(), // ban con fecha vencida: Better Auth ya no lo considera dado de baja
};
const deletedId = String(oid()); // nunca tuvo documento en "user": equivale a un usuario eliminado (DF36)
const EMAIL = "test72-secreto@example.invalid";

let port = 0;
async function get(path: string): Promise<{ status: number; body: any; raw: string }> {
  const response = await fetch(`http://127.0.0.1:${port}/api${path}`);
  const raw = await response.text();
  return { status: response.status, body: JSON.parse(raw), raw };
}

// Todo lo que devolvió algún endpoint: sobre ese texto se chequea la privacidad.
const seenResponses: string[] = [];
async function ask(path: string) {
  const result = await get(path);
  seenResponses.push(result.raw);
  return result;
}

const FORBIDDEN_KEYS = [
  "email",
  "role",
  "banned",
  "banReason",
  "banExpires",
  "emailVerified",
  "password",
  "token",
  "session",
  "sessions",
  "ipAddress",
  "userAgent",
  "ownerId",
  "userId",
  "isPublic",
  "active",
  "deletedAt",
];
function keysOf(value: unknown, found: Set<string> = new Set()): Set<string> {
  if (Array.isArray(value)) value.forEach((item) => keysOf(item, found));
  else if (value && typeof value === "object") {
    for (const [key, inner] of Object.entries(value)) {
      found.add(key);
      keysOf(inner, found);
    }
  }
  return found;
}

async function cleanup(): Promise<void> {
  const ids = [...Object.values(users).map(String), deletedId];
  await mongoose.connection.collection("user").deleteMany({ test72: true });
  await Rating.collection.deleteMany({ userId: { $in: ids } });
  await List.collection.deleteMany({ ownerId: { $in: ids } });
  await Title.collection.deleteMany({ title: { $regex: `^${TAG}` } });
}

async function run(): Promise<void> {
  await connectMongoDB();
  assert.equal(
    mongoose.connection.name,
    "peliculas-dev",
    "esta prueba solo corre contra peliculas-dev",
  );
  console.log(`[probar] base de datos: ${mongoose.connection.name}`);
  const collectionsBefore = (await mongoose.connection.listCollections())
    .map((item) => item.name)
    .sort();

  await cleanup();
  const app = express();
  app.use(express.json());
  app.use("/api", apiRouter);
  app.use(errorHandler);
  const server = app.listen(0);
  port = (server.address() as AddressInfo).port;

  try {
    // ---- Datos de prueba ----
    const catalog = await Title.find({ active: { $ne: false }, posterUrl: { $exists: true } })
      .limit(14)
      .lean<{ _id: Types.ObjectId; type: string }[]>();
    assert.ok(catalog.length >= 12, "hacen falta al menos 12 títulos activos en peliculas-dev");
    const inactiveTitleId = oid();
    await Title.collection.insertOne({
      _id: inactiveTitleId,
      type: "movie",
      title: `${TAG} título dado de baja`,
      genres: [],
      active: false,
      deletedAt: new Date(),
    });

    const now = Date.now();
    await mongoose.connection.collection("user").insertMany([
      {
        _id: users.active,
        name: "Test72 Activo",
        username: "test72activo",
        email: EMAIL,
        role: "admin",
        emailVerified: true,
        image: null,
        banned: false,
        createdAt: new Date(now - 30 * DAY),
        test72: true,
      },
      {
        _id: users.banned,
        name: "Test72 Baneado",
        username: "test72baneado",
        email: "test72-baneado@example.invalid",
        role: "user",
        banned: true,
        createdAt: new Date(now - 30 * DAY),
        test72: true,
      },
      {
        _id: users.expired,
        name: "Test72 Ban vencido",
        username: "test72vencido",
        email: "test72-vencido@example.invalid",
        role: "user",
        banned: true,
        banExpires: new Date(now - DAY),
        createdAt: new Date(now - 30 * DAY),
        test72: true,
      },
    ]);

    const active = String(users.active);
    const base = (userId: string, titleId: Types.ObjectId, extra: object = {}) => ({
      userId,
      titleId,
      season: null,
      watched: false,
      liked: false,
      watchlist: false,
      hasSpoilers: false,
      watchedAt: null,
      active: true,
      deletedAt: null,
      createdAt: new Date(now - DAY),
      updatedAt: new Date(now - DAY),
      ...extra,
    });
    const longReview = `${"Una reseña muy larga. ".repeat(40)}FIN`; // ~880 caracteres
    const ratings = [
      // active: 10 títulos vistos (nivel Espectador curioso), 2 reseñas visibles
      ...catalog.slice(0, 10).map((title) => base(active, title._id, { watched: true })),
      base(active, catalog[0]._id, {
        season: 1,
        watched: true,
        review: longReview,
        score: 4,
        createdAt: new Date(now - 1000),
      }),
      base(active, catalog[1]._id, {
        season: 1,
        review: "Corta y buena " + TAG,
        score: 5,
        hasSpoilers: true,
        createdAt: new Date(now - 2000),
      }),
      // No tienen que aparecer: reseña ocultada por un moderador y reseña de un título dado de baja
      base(active, catalog[2]._id, {
        season: 1,
        review: `oculta ${TAG}`,
        active: false,
        deletedAt: new Date(),
      }),
      base(active, inactiveTitleId, { review: `de título inactivo ${TAG}`, watched: true }),
      // Reseñas de usuarios dados de baja, eliminados y con el ban vencido
      base(String(users.banned), catalog[3]._id, {
        review: `de baneado ${TAG}`,
        createdAt: new Date(now - 10),
      }),
      base(deletedId, catalog[3]._id, {
        review: `de eliminado ${TAG}`,
        createdAt: new Date(now - 20),
      }),
      base(String(users.expired), catalog[3]._id, {
        review: `de ban vencido ${TAG}`,
        createdAt: new Date(now - 30),
      }),
    ];
    await Rating.collection.insertMany(ratings);

    const item = (titleId: Types.ObjectId) => ({ titleId, addedAt: new Date() });
    const list = (ownerId: string, name: string, titles: Types.ObjectId[], extra: object = {}) => ({
      ownerId,
      name: `${TAG} ${name}`,
      isPublic: true,
      active: true,
      deletedAt: null,
      items: titles.map(item),
      createdAt: new Date(now - DAY),
      updatedAt: new Date(now - DAY),
      ...extra,
    });
    await List.collection.insertMany([
      list(
        active,
        "pública grande",
        catalog.slice(0, 12).map((title) => title._id),
      ),
      list(active, "pública chica", [catalog[0]._id, catalog[1]._id]),
      list(
        active,
        "PRIVADA",
        catalog.slice(0, 13).map((title) => title._id),
        { isPublic: false },
      ),
      list(active, "oculta por moderación", [catalog[0]._id], { active: false }),
      list(active, "solo títulos de baja", [inactiveTitleId]),
      list(active, "vacía", []),
      list(String(users.banned), "de baneado", [catalog[0]._id]),
      list(deletedId, "de eliminado", [catalog[0]._id]),
    ]);
    ok("datos de prueba insertados (se borran al terminar)");

    // ---- Reseñas ----
    section("GET /api/comunidad/resenas");
    const reviews = await ask("/comunidad/resenas?limit=50");
    assert.equal(reviews.status, 200);
    const mine = reviews.body.data.filter((review: any) => review.author.id === active);
    const texts = JSON.stringify(reviews.body);
    assert.equal(mine.length, 2, "las 2 reseñas visibles de active");
    ok("trae las reseñas visibles del usuario activo (2)");
    for (const hidden of ["de baneado", "de eliminado", "de título inactivo", "oculta"]) {
      assert.ok(!texts.includes(`${hidden} ${TAG}`), `no tiene que aparecer: ${hidden}`);
    }
    ok(
      "no aparecen las de usuarios dados de baja o eliminados, de títulos inactivos ni las ocultas",
    );
    assert.ok(texts.includes(`de ban vencido ${TAG}`), "un ban vencido ya no oculta al usuario");
    ok("un ban con fecha vencida no oculta al usuario");
    const long = mine.find((review: any) => review.truncated);
    assert.ok(long, "la reseña larga viene recortada");
    assert.ok([...long.text].length <= REVIEW_TEXT_MAX + 1 && long.text.endsWith("…"));
    assert.ok(!long.text.includes("FIN"));
    const short = mine.find((review: any) => !review.truncated);
    assert.equal(short.text, "Corta y buena " + TAG);
    assert.equal(short.hasSpoilers, true);
    ok(`recorta a ${REVIEW_TEXT_MAX} caracteres (truncated) y deja las cortas enteras`);
    const first = reviews.body.data[0];
    assert.deepEqual(
      Object.keys(first).sort(),
      [
        "author",
        "createdAt",
        "hasSpoilers",
        "id",
        "score",
        "season",
        "text",
        "title",
        "truncated",
      ].sort(),
    );
    assert.deepEqual(Object.keys(first.title).sort(), ["id", "posterUrl", "title", "type", "year"]);
    assert.deepEqual(Object.keys(first.author).sort(), [
      "id",
      "image",
      "level",
      "name",
      "username",
    ]);
    assert.deepEqual(Object.keys(first.author.level).sort(), ["key", "name"]);
    ok("la forma de cada reseña: id, puntaje, texto, fecha, título y autor público con nivel");
    assert.equal(mine[0].author.level.key, "espectador-curioso");
    ok("el nivel del autor sale de los títulos vistos (10 → Espectador curioso)");
    const dates = reviews.body.data.map((review: any) => Date.parse(review.createdAt));
    assert.deepEqual(
      dates,
      [...dates].sort((a, b) => b - a),
    );
    ok("de la más nueva a la más vieja");

    // Paginación
    const total = reviews.body.meta.total;
    assert.ok(total >= 3);
    const page1 = await ask("/comunidad/resenas?limit=2&page=1");
    const page2 = await ask("/comunidad/resenas?limit=2&page=2");
    assert.deepEqual(page1.body.meta, {
      total,
      page: 1,
      limit: 2,
      totalPages: Math.ceil(total / 2),
    });
    assert.equal(page1.body.data.length, 2);
    assert.ok(page2.body.data.every((r: any) => !page1.body.data.some((x: any) => x.id === r.id)));
    const far = await ask(`/comunidad/resenas?limit=2&page=${Math.ceil(total / 2) + 5}`);
    assert.equal(far.status, 200);
    assert.deepEqual(far.body.data, []);
    assert.equal(far.body.meta.total, total);
    ok(
      "paginación: meta { total, page, limit, totalPages }, páginas sin repetidos y página lejana vacía",
    );
    const series = await ask("/comunidad/resenas?type=series&limit=50");
    assert.ok(series.body.data.every((review: any) => review.title.type === "series"));
    const movies = await ask("/comunidad/resenas?type=movie&limit=50");
    assert.ok(movies.body.data.every((review: any) => review.title.type === "movie"));
    assert.equal(series.body.meta.total + movies.body.meta.total, total);
    ok("filtro type=movie|series (y entre los dos suman el total)");

    // ---- Listas ----
    section("GET /api/comunidad/listas");
    const lists = await ask("/comunidad/listas?limit=50");
    assert.equal(lists.status, 200);
    const names: string[] = lists.body.data.map((one: any) => one.name);
    assert.ok(names.includes(`${TAG} pública grande`) && names.includes(`${TAG} pública chica`));
    for (const hidden of [
      "PRIVADA",
      "oculta por moderación",
      "solo títulos de baja",
      "vacía",
      "de baneado",
      "de eliminado",
    ]) {
      assert.ok(!names.includes(`${TAG} ${hidden}`), `no tiene que aparecer: ${hidden}`);
    }
    ok(
      "solo públicas y activas, con títulos visibles y de usuarios activos (sin privadas, ocultas, vacías, de baneados ni de eliminados)",
    );
    assert.ok(names.indexOf(`${TAG} pública grande`) < names.indexOf(`${TAG} pública chica`));
    const counts: number[] = lists.body.data.map((one: any) => one.itemsCount);
    assert.deepEqual(
      counts,
      [...counts].sort((a, b) => b - a),
    );
    const big = lists.body.data.find((one: any) => one.name === `${TAG} pública grande`);
    assert.equal(big.itemsCount, 12);
    assert.ok(big.posters.length > 0 && big.posters.length <= 4);
    assert.deepEqual(Object.keys(big.owner).sort(), ["id", "image", "name", "username"]);
    assert.deepEqual(Object.keys(big).sort(), [
      "description",
      "id",
      "itemsCount",
      "name",
      "owner",
      "posters",
      "updatedAt",
    ]);
    ok("ordenadas por cantidad de títulos; con dueño público, itemsCount y hasta 4 pósters");
    const lp1 = await ask("/comunidad/listas?limit=1&page=1");
    const lp2 = await ask("/comunidad/listas?limit=1&page=2");
    assert.equal(lp1.body.meta.total, lists.body.meta.total);
    assert.equal(lp1.body.meta.totalPages, lists.body.meta.total);
    assert.notEqual(lp1.body.data[0].id, lp2.body.data[0].id);
    ok("paginación de listas");

    // ---- Críticos ----
    section("GET /api/comunidad/criticos");
    // El endpoint admite como mucho 20, y la base de dev puede tener más usuarios con reseñas (por ejemplo los demo de
    // seed:comunidad) que dejen a los de prueba fuera del top. Por eso la presencia, el orden y los contadores se
    // chequean contra el MISMO servicio que usa el controller, sin tope, y el endpoint solo contra ese resultado.
    const critics = await ask("/comunidad/criticos?limit=20");
    assert.equal(critics.status, 200);
    const rows: any[] = JSON.parse(JSON.stringify(await listCritics(1000)));
    const ids: string[] = rows.map((row: any) => row.id);
    assert.deepEqual(
      critics.body.data.map((row: any) => row.id),
      ids.slice(0, 20),
    );
    assert.deepEqual(critics.body.data, rows.slice(0, 20));
    ok("el endpoint (limit=20) devuelve los primeros 20 del ranking completo, con la misma forma");
    assert.ok(ids.includes(active) && ids.includes(String(users.expired)));
    assert.ok(!ids.includes(String(users.banned)) && !ids.includes(deletedId));
    ok("incluye al activo (y al del ban vencido); no a los dados de baja ni a los eliminados");
    const order = LEVELS.map(({ key }) => key as string);
    for (let i = 1; i < rows.length; i++) {
      const [a, b] = [rows[i - 1], rows[i]];
      const [la, lb] = [order.indexOf(a.level.key), order.indexOf(b.level.key)];
      assert.ok(la > lb || (la === lb && a.counts.reviews >= b.counts.reviews));
    }
    ok("ordenados por nivel y, a igualdad, por cantidad de reseñas");
    const me = rows.find((row: any) => row.id === active);
    assert.deepEqual(me.counts, { watched: 10, reviews: 2, lists: 2 });
    assert.equal(me.level.key, "espectador-curioso");
    assert.deepEqual(Object.keys(me).sort(), [
      "counts",
      "id",
      "image",
      "level",
      "name",
      "username",
    ]);
    ok("contadores: títulos vistos (10), reseñas (2) y listas públicas visibles (2)");
    assert.ok(rows.every((row: any) => row.counts.reviews > 0));
    const top2 = await ask("/comunidad/criticos?limit=2");
    assert.equal(top2.body.data.length, Math.min(2, rows.length));
    assert.deepEqual(
      top2.body.data.map((row: any) => row.id),
      ids.slice(0, 2),
    );
    const topDefault = await ask("/comunidad/criticos");
    assert.ok(topDefault.body.data.length <= 10);
    ok("limit (2 y 10 por defecto) y siempre el mismo orden");

    // ---- Perfil público ----
    section("GET /api/comunidad/usuarios/:id");
    const profile = await ask(`/comunidad/usuarios/${active}`);
    assert.equal(profile.status, 200);
    const data = profile.body.data;
    assert.deepEqual(Object.keys(data).sort(), [
      "counts",
      "id",
      "image",
      "level",
      "lists",
      "memberSince",
      "name",
      "reviews",
      "username",
    ]);
    assert.equal(data.name, "Test72 Activo");
    assert.equal(data.username, "test72activo");
    assert.equal(data.level.key, "espectador-curioso");
    assert.equal(
      new Date(data.memberSince).toISOString().slice(0, 10),
      new Date(now - 30 * DAY).toISOString().slice(0, 10),
    );
    assert.deepEqual(data.counts, { watched: 10, reviews: 2, lists: 2 });
    assert.equal(data.reviews.length, 2);
    assert.equal(data.lists.length, 2);
    assert.ok(data.reviews.every((review: any) => !("author" in review)));
    assert.ok(data.lists.every((one: any) => !("owner" in one) && !one.name.includes("PRIVADA")));
    ok("nombre, @usuario, nivel, fecha de alta, contadores, sus reseñas y sus listas públicas");
    assert.equal((await ask(`/comunidad/usuarios/${users.expired}`)).status, 200);
    ok("el del ban vencido tiene perfil");

    for (const [label, id] of [
      ["inexistente", String(oid())],
      ["dado de baja", String(users.banned)],
      ["eliminado", deletedId],
    ] as const) {
      const response = await ask(`/comunidad/usuarios/${id}`);
      assert.equal(response.status, 404, label);
      assert.deepEqual(response.body, {
        success: false,
        error: { message: "Usuario no encontrado" },
      });
    }
    ok("404 con el formato de error de siempre si no existe, está eliminado o dado de baja");
    const bad = await ask("/comunidad/usuarios/a%20b");
    assert.equal(bad.status, 400);
    assert.equal(bad.body.success, false);
    assert.ok(bad.body.error.details.id);
    ok("400 con un id mal formado");

    // ---- Resumen del inicio ----
    section("GET /api/inicio/comunidad");
    const home = await ask("/inicio/comunidad");
    assert.equal(home.status, 200);
    assert.deepEqual(Object.keys(home.body.data).sort(), ["critics", "lists", "reviews"]);
    assert.ok(home.body.data.reviews.length <= 6 && home.body.data.reviews.length > 0);
    assert.ok(home.body.data.lists.length <= 4 && home.body.data.lists.length > 0);
    assert.ok(home.body.data.critics.length <= 5 && home.body.data.critics.length > 0);
    assert.deepEqual(
      home.body.data.reviews.map((review: any) => review.id),
      reviews.body.data.slice(0, home.body.data.reviews.length).map((review: any) => review.id),
    );
    assert.deepEqual(
      home.body.data.critics.map((row: any) => row.id),
      ids.slice(0, home.body.data.critics.length),
    );
    ok(
      "6 reseñas, 4 listas y 5 críticos en un solo pedido, con las mismas reglas y el mismo orden",
    );

    // ---- Validación ----
    section("Validación (Zod)");
    for (const path of [
      "/comunidad/resenas?limit=0",
      "/comunidad/resenas?limit=51",
      "/comunidad/resenas?page=0",
      "/comunidad/resenas?page=abc",
      "/comunidad/resenas?type=documental",
      "/comunidad/listas?limit=51",
      "/comunidad/criticos?limit=21",
      "/comunidad/criticos?limit=0",
    ]) {
      const response = await get(path);
      assert.equal(response.status, 400, path);
      assert.equal(response.body.success, false);
      assert.ok(response.body.error.details, path);
    }
    ok("400 con details por campo: limit fuera de rango, page inválida, type inválido");

    // ---- Privacidad: sobre TODO lo que devolvieron los endpoints ----
    section("Privacidad (chequeo automático sobre el JSON de todas las respuestas)");
    const all = seenResponses.join("\n");
    for (const response of seenResponses) {
      const found = keysOf(JSON.parse(response));
      for (const key of FORBIDDEN_KEYS) assert.ok(!found.has(key), `aparece la clave "${key}"`);
    }
    ok(`ninguna respuesta trae las claves: ${FORBIDDEN_KEYS.join(", ")}`);
    assert.ok(!/@example\.invalid/.test(all) && !all.includes(EMAIL));
    assert.ok(!all.includes("PRIVADA") && !all.includes("oculta por moderación"));
    ok("ni emails, ni roles (el de test72activo es admin y no se ve), ni listas privadas");

    // ---- Tiempos (informativo) ----
    section("Tiempos contra peliculas-dev (informativo; el primero incluye abrir la conexión)");
    for (const path of [
      "/comunidad/resenas",
      "/comunidad/listas",
      "/comunidad/criticos",
      `/comunidad/usuarios/${active}`,
      "/inicio/comunidad",
    ]) {
      const times: number[] = [];
      for (let i = 0; i < 3; i++) {
        const start = performance.now();
        await get(path);
        times.push(Math.round(performance.now() - start));
      }
      console.log(`  ${path.padEnd(48)} ${times.join(" / ")} ms`);
    }
  } finally {
    await cleanup();
    // Sin esto, las conexiones keep-alive de fetch dejan el proceso abierto un buen rato.
    server.closeAllConnections();
    server.close();
  }

  const collectionsAfter = (await mongoose.connection.listCollections())
    .map((item) => item.name)
    .sort();
  assert.deepEqual(collectionsAfter, collectionsBefore, "no se tiene que crear ninguna colección");
  const left =
    (await mongoose.connection.collection("user").countDocuments({ test72: true })) +
    (await List.collection.countDocuments({ name: { $regex: `^${TAG}` } })) +
    (await Title.collection.countDocuments({ title: { $regex: `^${TAG}` } }));
  assert.equal(left, 0, "se borraron los datos de prueba");
  console.log("\n  ✔ sin colecciones nuevas y datos de prueba borrados");
}

run()
  .then(async () => {
    await disconnectMongoDB();
    console.log("\n[probar] todo bien");
    // lib/auth.ts (Better Auth, por el router) deja su propia conexión a Mongo abierta: se sale a mano.
    process.exit(0);
  })
  .catch(async (error: unknown) => {
    console.error("\n[probar] FALLÓ:", error);
    await cleanup().catch(() => undefined);
    await disconnectMongoDB().catch(() => undefined);
    process.exit(1);
  });
