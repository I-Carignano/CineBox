// Prueba de "Dónde ver en Argentina" (npm run probar:plataformas, DF74), contra peliculas-dev y SIN RED: no llama a
// TMDB ni a Groq (usa lo que dejó `npm run resync:tmdb`). Levanta la API en un puerto libre y le pega por HTTP.
// Para probar un título manual y el PUT del admin inserta UN documento marcado ("__test74__") en la colección titles que ya
// existe y lo borra al terminar (también al empezar, por si una corrida anterior se cortó). No crea bases ni colecciones.
// Falla (exit 1) si alguna regla no se cumple.
import "dotenv/config";
import assert from "node:assert/strict";
import express from "express";
import { connectMongoDB, disconnectMongoDB } from "../src/config/db.js";
import { platformHomepage } from "../src/lib/streaming-platforms.js";
import { errorHandler } from "../src/middlewares/error-handler.js";
import Title from "../src/models/Title.js";
import { createTitleSchema } from "../src/schemas/title.schema.js";
import apiRouter from "../src/routes/index.js";
import { mapMovie, mapSeries } from "../src/services/tmdb.mapper.js";
import { replaceTitle } from "../src/services/titles.service.js";
import { TmdbMovieDetails, TmdbSeriesDetails } from "../src/types/tmdb.types.js";

const ok = (message: string) => console.log(`  ✔ ${message}`);
const section = (name: string) => console.log(`\n${name}`);
const TAG = "__test74__";

let port = 0;
async function get(path: string): Promise<{ status: number; body: any }> {
  const response = await fetch(`http://127.0.0.1:${port}/api${path}`);
  return { status: response.status, body: await response.json() };
}

const LINK = "https://www.themoviedb.org/movie/157336-interstellar/watch?locale=AR";
const watchOf = (results: unknown) => ({ id: 1, title: "X", "watch/providers": { results } });

// Mapper: results.AR.link → watchLink (sin pedidos extra: viene en el mismo append_to_response).
function testMapper(): void {
  section("1. Mapper de TMDB (watchLink y providerId)");
  const withAR = mapMovie(
    watchOf({
      AR: {
        link: LINK,
        flatrate: [{ provider_id: 8, provider_name: "Netflix", logo_path: "/n.jpg" }],
      },
      US: { link: "https://www.themoviedb.org/movie/1/watch?locale=US" },
    }) as TmdbMovieDetails,
  );
  assert.equal(withAR.watchLink, LINK);
  assert.ok(withAR.watchLink?.includes("locale=AR"));
  assert.equal(withAR.providersAR[0].providerId, 8);
  ok(
    "con results.AR: watchLink = results.AR.link (locale=AR) y cada plataforma guarda su providerId",
  );

  const onlyUS = mapMovie(watchOf({ US: { link: LINK.replace("AR", "US") } }) as TmdbMovieDetails);
  assert.equal(onlyUS.watchLink, null);
  assert.deepEqual(onlyUS.providersAR, []);
  assert.equal(mapMovie({ id: 1, title: "X" } as TmdbMovieDetails).watchLink, null);
  ok("sin results.AR (o sin watch/providers): watchLink = null");

  const onlyRent = mapMovie(
    watchOf({
      AR: { link: LINK, rent: [{ provider_id: 10, provider_name: "Amazon Video" }] },
    }) as TmdbMovieDetails,
  );
  assert.equal(onlyRent.watchLink, LINK);
  assert.deepEqual(onlyRent.providersAR, []);
  ok(
    "AR con solo alquiler/compra: guarda el link (la página existe) pero providersAR queda vacío, como antes",
  );

  for (const bad of [
    "javascript:alert(1)",
    "http://www.themoviedb.org/movie/1/watch",
    "https://evil.example/x",
    "no es una url",
    42,
    null,
  ]) {
    assert.equal(
      mapMovie(watchOf({ AR: { link: bad } }) as TmdbMovieDetails).watchLink,
      null,
      String(bad),
    );
  }
  ok(
    "un link que no es https://www.themoviedb.org (javascript:, http, otro dominio, basura) se descarta",
  );

  const series = mapSeries({
    id: 2,
    name: "S",
    "watch/providers": {
      results: {
        AR: { link: LINK, flatrate: [{ provider_id: 119, provider_name: "Amazon Prime Video" }] },
      },
    },
  } as TmdbSeriesDetails);
  assert.equal(series.watchLink, LINK);
  assert.equal(series.providersAR[0].providerId, 119);
  ok("las series se mapean igual");

  const noId = mapMovie(
    watchOf({
      AR: {
        link: LINK,
        flatrate: [{ provider_name: "Rara" }, { provider_id: -3, provider_name: "Mala" }],
      },
    }) as TmdbMovieDetails,
  );
  assert.deepEqual(
    noId.providersAR.map((p) => p.providerId),
    [undefined, undefined],
  );
  ok("una plataforma sin id (o con un id inválido) queda sin providerId, no falla");
}

// Tabla de respaldo.
function testTable(): void {
  section("2. Tabla providerId → home (lib/streaming-platforms)");
  const known: [number, string][] = [
    [8, "netflix.com"],
    [119, "primevideo.com"],
    [337, "disneyplus.com"],
    [1899, "hbomax.com"],
    [531, "paramountplus.com"],
    [350, "tv.apple.com"],
    [2302, "mercadolibre.com.ar"],
    [339, "movistar.com.ar"],
    [283, "crunchyroll.com"],
    [11, "mubi.com"],
  ];
  for (const [id, host] of known) {
    const url = platformHomepage(id);
    assert.ok(
      url && url.startsWith("https://") && new URL(url).hostname.endsWith(host),
      `${id} → ${url}`,
    );
  }
  ok(
    "Netflix, Prime Video, Disney+, HBO Max, Paramount+, Apple TV, Mercado Play, Movistar TV, Crunchyroll y MUBI tienen home https",
  );
  assert.equal(platformHomepage(999999), null);
  assert.equal(platformHomepage(undefined), null);
  assert.equal(platformHomepage(null), null);
  ok("una plataforma que no está en el mapa, o sin id, da null (no tira)");
}

// Schemas de Zod del admin.
function testZod(): void {
  section("3. Schemas del admin (el PUT puede reenviar watchLink y providerId)");
  const base = { type: "movie", title: "X" } as const;
  assert.ok(
    createTitleSchema.safeParse({
      ...base,
      watchLink: LINK,
      providersAR: [{ name: "Netflix", providerId: 8 }],
    }).success,
  );
  assert.ok(createTitleSchema.safeParse({ ...base, watchLink: null }).success);
  assert.ok(createTitleSchema.safeParse(base).success);
  ok("watchLink (https o null) y providerId se aceptan; son opcionales");
  for (const bad of ["javascript:alert(1)", "http://www.themoviedb.org/x", "no es url"]) {
    assert.equal(createTitleSchema.safeParse({ ...base, watchLink: bad }).success, false, bad);
  }
  assert.equal(
    createTitleSchema.safeParse({ ...base, providersAR: [{ name: "N", providerId: 0 }] }).success,
    false,
  );
  assert.equal(
    createTitleSchema.safeParse({ ...base, providersAR: [{ name: "N", homepage: "https://a.b" }] })
      .success,
    false,
  );
  ok(
    "watchLink que no es https se rechaza; providerId inválido también; homepage no se acepta (es solo de lectura)",
  );
}

// API real contra los títulos de dev (resincronizados).
async function testApi(): Promise<void> {
  section("4. API contra peliculas-dev (tras npm run resync:tmdb)");
  const withLink = await Title.findOne({
    source: "tmdb",
    active: true,
    watchLink: { $ne: null },
    "providersAR.0": { $exists: true },
  }).lean();
  assert.ok(
    withLink,
    "no hay ningún título de TMDB con watchLink y plataformas en dev: correr npm run resync:tmdb",
  );
  const detail = await get(`/titulos/${withLink._id}`);
  assert.equal(detail.status, 200);
  assert.ok(detail.body.watchLink.startsWith("https://www.themoviedb.org/"), detail.body.watchLink);
  assert.ok(detail.body.watchLink.includes("locale=AR"), detail.body.watchLink);
  ok(`${withLink.title}: watchLink = ${detail.body.watchLink}`);
  for (const provider of detail.body.providersAR) {
    assert.ok("homepage" in provider, `${provider.name} sin la clave homepage`);
    assert.equal(provider.homepage, platformHomepage(provider.providerId));
  }
  const known = detail.body.providersAR.filter(
    (p: any) => p.providerId !== undefined && platformHomepage(p.providerId),
  );
  assert.ok(known.length > 0);
  for (const provider of known) assert.match(provider.homepage, /^https:\/\//);
  ok(
    `plataformas: ${detail.body.providersAR.map((p: any) => `${p.name} → ${p.homepage}`).join(" · ")}`,
  );

  const noAR = await Title.findOne({ source: "tmdb", active: true, watchLink: null }).lean();
  assert.ok(noAR, "no hay un título de TMDB sin datos de Argentina en dev");
  const detailNoAR = await get(`/titulos/${noAR._id}`);
  assert.equal(detailNoAR.body.watchLink, null);
  assert.deepEqual(detailNoAR.body.providersAR, []);
  ok(`${noAR.title} (sin datos de Argentina): watchLink = null y providersAR vacío`);

  const all = await Title.find({ source: "tmdb" }, { watchLink: 1, providersAR: 1 }).lean();
  assert.ok(
    all.every((t) => !t.watchLink || t.watchLink.includes("locale=AR")),
    "algún watchLink no es de Argentina",
  );
  assert.ok(
    all.every((t) => !t.watchLink || t.watchLink.startsWith("https://www.themoviedb.org/")),
  );
  assert.ok(
    all.every((t) => t.providersAR.every((p) => p.providerId !== undefined)),
    "plataformas sin providerId tras el resync",
  );
  const unmapped = new Set(
    all
      .flatMap((t) => t.providersAR)
      .filter((p) => !platformHomepage(p.providerId))
      .map((p) => p.name),
  );
  ok(
    `los ${all.length} títulos de TMDB: todos los watchLink son https://www.themoviedb.org con locale=AR y todas las plataformas tienen providerId`,
  );
  ok(
    `plataformas sin home en el mapa (devuelven homepage null): ${[...unmapped].join(", ") || "ninguna"}`,
  );

  const list = await get(`/titulos?limit=5`);
  assert.equal(list.status, 200);
  assert.ok(
    list.body.data.every(
      (t: any) => "watchLink" in t && t.providersAR.every((p: any) => "homepage" in p),
    ),
  );
  ok("el listado también trae watchLink y homepage");
}

// Título manual (sin TMDB) y el PUT del admin, que no tiene que perder el link.
async function testManualAndPut(): Promise<void> {
  section("5. Título manual y PUT del admin");
  const manual = await Title.create({
    type: "movie",
    title: `${TAG} manual`,
    source: "manual",
    providersAR: [{ name: "Netflix" }],
  });
  const detail = await get(`/titulos/${manual._id}`);
  assert.equal(detail.body.watchLink, null);
  assert.equal(detail.body.providersAR[0].homepage, null);
  ok("un alta manual sin ids: watchLink null y homepage null (no tira)");

  await Title.updateOne(
    { _id: manual._id },
    {
      $set: {
        watchLink: LINK,
        providersAR: [
          { name: "Netflix", logoUrl: "https://image.tmdb.org/t/p/w92/n.jpg", providerId: 8 },
        ],
      },
    },
  );
  const saved = await Title.findById(manual._id);
  assert.ok(saved);
  // Lo que manda hoy el formulario del admin: solo nombre y logo, sin providerId ni watchLink.
  const input = createTitleSchema.parse({
    type: "movie",
    title: `${TAG} manual`,
    providersAR: [{ name: "Netflix", logoUrl: "https://image.tmdb.org/t/p/w92/n.jpg" }],
  });
  const replaced = await replaceTitle(saved, input);
  const json = JSON.parse(JSON.stringify(replaced));
  assert.equal(json.watchLink, LINK);
  assert.equal(json.providersAR[0].providerId, 8);
  assert.equal(json.providersAR[0].homepage, platformHomepage(8));
  ok("PUT sin watchLink ni providerId: se conservan (el formulario del admin no los reenvía)");
  const cleared = await replaceTitle(
    replaced,
    createTitleSchema.parse({
      type: "movie",
      title: `${TAG} manual`,
      providersAR: [{ name: "Otra" }],
    }),
  );
  assert.equal(JSON.parse(JSON.stringify(cleared)).providersAR[0].providerId, undefined);
  ok("una plataforma nueva en el PUT no hereda el providerId de otra");
}

async function cleanup(): Promise<void> {
  await Title.deleteMany({ title: { $regex: `^${TAG}` } });
}

async function run(): Promise<void> {
  await connectMongoDB();
  await cleanup();
  const app = express();
  app.use(express.json());
  app.use("/api", apiRouter);
  app.use(errorHandler);
  const server = app.listen(0);
  port = (server.address() as import("node:net").AddressInfo).port;
  try {
    testMapper();
    testTable();
    testZod();
    await testApi();
    await testManualAndPut();
    console.log("\nTodo bien: las pruebas de DF74 pasaron.");
  } finally {
    await cleanup();
    server.closeAllConnections();
    server.close();
    await disconnectMongoDB();
  }
}

run().then(
  () => process.exit(0),
  (error: unknown) => {
    console.error("\n✘ Falló:", error instanceof Error ? error.message : error);
    process.exit(1);
  },
);
