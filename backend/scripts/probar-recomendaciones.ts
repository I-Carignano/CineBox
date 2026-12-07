// Prueba de las recomendaciones personales (npm run probar:recomendaciones, DF70): perfil de gustos, Modo deslizar,
// "¿Qué veo hoy?" y "Recomendados". SIN RED y SIN ESCRIBIR: lee el catálogo y las calificaciones de la base de
// MONGODB_URI (peliculas-dev) y arma los gustos de prueba en memoria; no crea usuarios, calificaciones ni colecciones.
// No llama a Groq ni a TMDB. Falla (exit 1) si alguna regla no se cumple.
import "dotenv/config";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { connectMongoDB, disconnectMongoDB } from "../src/config/db.js";
import Rating from "../src/models/Rating.js";
import Title from "../src/models/Title.js";
import { pickTonight } from "../src/services/quiz.service.js";
import { recommendFor } from "../src/services/recommendations.service.js";
import { decadeOf, pickDiverse, qualityCandidate } from "../src/services/personalized.service.js";
import { scoreNet } from "../src/services/similar.service.js";
import { pickDeck } from "../src/services/swipe.service.js";
import {
  buildProfile,
  collectSignals,
  EMPTY_PROFILE,
  getTasteProfile,
  makeProfile,
  seedWeight,
  TasteSeed,
} from "../src/services/taste.service.js";
import {
  getKeywordStats,
  MIN_VOTES_TO_RECOMMEND,
  TitleLean,
} from "../src/services/titles.service.js";

const ok = (message: string) => console.log(`  ✔ ${message}`);
const section = (name: string) => console.log(`\n${name}`);

// Azar repetible (mulberry32): así las pruebas "de azar" no fallan por mala suerte.
function seeded(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const THRILLER: string[] = ["suspenso", "crimen", "misterio", "terror"];
const isThriller = (title: TitleLean) => title.genres.some((genre) => THRILLER.includes(genre));
const ids = (titles: TitleLean[]) => titles.map((title) => String(title._id));
const decades = (titles: TitleLean[]) => new Set(titles.map((title) => decadeOf(title)));
const maxPerDecade = (titles: TitleLean[]) => {
  const count = new Map<number | null, number>();
  for (const title of titles) count.set(decadeOf(title), (count.get(decadeOf(title)) ?? 0) + 1);
  return Math.max(...count.values());
};
const seed = (
  title: TitleLean,
  weight: number,
  source: TasteSeed["source"] = "rated",
): TasteSeed => ({
  title,
  weight,
  source,
});

async function run(): Promise<void> {
  await connectMongoDB();
  console.log(`[probar] base de datos: ${mongoose.connection.name} (solo lectura)`);
  assert.equal(
    mongoose.connection.name,
    "peliculas-dev",
    "esta prueba solo corre contra peliculas-dev",
  );

  const catalog = await Title.find({ active: { $ne: false } }).lean<TitleLean[]>();
  const now = new Date();
  const thrillers = catalog
    .filter((title) => isThriller(title) && title.type === "movie")
    .sort((a, b) => (b.tmdbRating ?? 0) - (a.tmdbRating ?? 0))
    .slice(0, 6);
  assert.ok(thrillers.length >= 4, "hacen falta al menos 4 thrillers en dev");

  // ---------------------------------------------------------------- perfil de gustos
  section("1. Perfil de gustos (pesos)");
  const none = { watched: false, liked: false, watchlist: false, reviewed: false, inList: false };
  assert.equal(seedWeight({ ...none, score: 5 })?.weight, 2);
  assert.equal(seedWeight({ ...none, score: 4 })?.weight, 1);
  assert.equal(seedWeight({ ...none, liked: true })?.weight, 1.5);
  assert.equal(seedWeight({ ...none, watchlist: true })?.weight, 1);
  assert.equal(seedWeight({ ...none, inList: true })?.weight, 0.75);
  assert.equal(seedWeight({ ...none, watched: true })?.weight, 0.5);
  assert.equal(seedWeight({ ...none, score: 3 }), null, "un 3 no dice nada");
  assert.equal(seedWeight({ ...none, watched: true, score: 3 }), null, "visto con 3: tampoco");
  assert.equal(
    seedWeight({ ...none, score: 5, liked: true, watchlist: true, inList: true })?.weight,
    4,
    "tope 4",
  );
  ok("puntaje, Me gusta, Quiero ver, listas y visto suman con su peso (y con tope)");
  const negative = seedWeight({ ...none, score: 1, liked: true });
  assert.deepEqual([negative?.negative, negative?.weight], [true, 2]);
  ok("un 1 estrella es negativa (peso 2) aunque tenga Me gusta");

  const rows = [
    {
      titleId: thrillers[0]._id,
      score: 5,
      watched: true,
      liked: false,
      watchlist: false,
      review: "",
    },
    {
      titleId: thrillers[1]._id,
      score: undefined,
      watched: false,
      liked: true,
      watchlist: false,
      review: "",
    },
    {
      titleId: thrillers[2]._id,
      score: 1.5,
      watched: true,
      liked: false,
      watchlist: false,
      review: "",
    },
    {
      titleId: thrillers[3]._id,
      score: undefined,
      watched: false,
      liked: false,
      watchlist: true,
      review: "",
    },
    // una serie con dos temporadas: el puntaje es el promedio (5 y 4 → 4,5)
    {
      titleId: thrillers[4]._id,
      score: 5,
      watched: true,
      liked: false,
      watchlist: false,
      review: "",
    },
    {
      titleId: thrillers[4]._id,
      score: 4,
      watched: true,
      liked: false,
      watchlist: false,
      review: "",
    },
    // una calificación a la que se le sacó todo no cuenta
    {
      titleId: thrillers[5]._id,
      score: undefined,
      watched: false,
      liked: false,
      watchlist: false,
      review: "",
    },
  ];
  const signals = collectSignals(rows, [String(thrillers[5]._id)]);
  assert.equal(signals.get(String(thrillers[4]._id))?.score, 4.5);
  const built = buildProfile(
    signals,
    new Map(thrillers.map((title) => [String(title._id), title])),
  );
  assert.equal(built.negatives.length, 1);
  assert.equal(built.negatives[0].title._id, thrillers[2]._id);
  assert.equal(
    built.positives.length,
    5,
    "5 positivas: 5★, Me gusta, Quiero ver, 4,5★ y la de la lista",
  );
  assert.equal(built.positives[0].weight, 2, "la de más peso (5 estrellas) va primera");
  assert.ok(
    built.seen.includes(String(thrillers[0]._id)) && !built.seen.includes(String(thrillers[1]._id)),
  );
  assert.ok(
    built.marked.includes(String(thrillers[3]._id)) &&
      built.marked.includes(String(thrillers[5]._id)),
  );
  ok("junta temporadas, descarta lo vacío y separa positivas, negativas, vistos y marcados");

  // ---------------------------------------------------------------- Modo deslizar
  section("2. Modo deslizar");
  // Un usuario que calificó alto thrillers (dos con 5 estrellas, otros con Me gusta y Quiero ver).
  const fan = makeProfile(
    [
      seed(thrillers[0], 2),
      seed(thrillers[1], 2),
      seed(thrillers[2], 1.5, "liked"),
      seed(thrillers[3], 1, "watchlist"),
    ],
    [],
    [String(thrillers[0]._id), String(thrillers[1]._id)],
    thrillers.slice(0, 4).map((title) => String(title._id)),
  );
  const fanSeeds = new Set(ids(thrillers.slice(0, 4)));

  const deck = await pickDeck(fan, "all", 20, [], seeded(1));
  const fanTitles = deck.picked.map(({ title }) => title);
  assert.equal(fanTitles.length, 20, "devuelve el lote completo");
  assert.equal(deck.personalized, true);
  const thrillerShare = fanTitles.filter(isThriller).length / fanTitles.length;
  assert.ok(
    thrillerShare >= 0.6,
    `mayormente thrillers (hubo ${Math.round(thrillerShare * 100)} %)`,
  );
  ok(`gustos de thriller → ${Math.round(thrillerShare * 100)} % thrillers`);
  assert.ok(
    decades(fanTitles).size >= 3,
    `de varias décadas (${[...decades(fanTitles)].join(", ")})`,
  );
  assert.ok(
    maxPerDecade(fanTitles) <= 6,
    `no más de ~30 % de una década (máx. ${maxPerDecade(fanTitles)})`,
  );
  ok(
    `de ${decades(fanTitles).size} décadas distintas, máximo ${maxPerDecade(fanTitles)} de 20 en una`,
  );
  assert.ok(
    fanTitles.every((title) => !fanSeeds.has(String(title._id))),
    "ninguna que ya marcó",
  );
  assert.ok(
    fanTitles.every((title) => !title.releaseDate || title.releaseDate <= now),
    "nada futuro",
  );
  assert.ok(
    fanTitles.every(
      (title) => title.tmdbVotes === undefined || title.tmdbVotes >= MIN_VOTES_TO_RECOMMEND,
    ),
    "con el mínimo de votos",
  );
  assert.ok(
    fanTitles.every((title) => title.posterUrl),
    "con póster",
  );
  ok("nada ya marcado, nada futuro, todos con votos suficientes y póster");
  assert.equal(new Set(ids(fanTitles)).size, 20, "sin repetidos");

  const types = new Set(fanTitles.map((title) => title.type));
  const movies = fanTitles.filter((title) => title.type === "movie").length;
  assert.ok(
    types.size === 2 && movies <= 13 && movies >= 7,
    `mezcla películas y series (${movies} películas)`,
  );
  ok(`mezcla películas y series (${movies} y ${20 - movies})`);

  const other = await pickDeck(fan, "all", 20, [], seeded(2));
  assert.notDeepEqual(ids(other.picked.map(({ title }) => title)), ids(fanTitles));
  const same = await pickDeck(fan, "all", 20, [], seeded(1));
  assert.deepEqual(
    ids(same.picked.map(({ title }) => title)),
    ids(fanTitles),
    "mismo azar, mismo mazo",
  );
  const real1 = await pickDeck(fan, "all", 20);
  const real2 = await pickDeck(fan, "all", 20);
  assert.notDeepEqual(
    ids(real1.picked.map(({ title }) => title)),
    ids(real2.picked.map(({ title }) => title)),
    "dos pedidos seguidos no son idénticos",
  );
  ok(
    "dos corridas seguidas no son idénticas (y con el mismo azar sí lo son: la prueba es repetible)",
  );

  // `exclude`: lo que ya pasó sin marcar no vuelve.
  const skipped = ids(fanTitles);
  const next = await pickDeck(fan, "all", 20, skipped, seeded(3));
  assert.ok(next.picked.every(({ title }) => !skipped.includes(String(title._id))));
  ok("respeta `exclude` (el segundo lote no repite el primero)");

  // Solo películas: no trae series.
  const onlyMovies = await pickDeck(fan, "movie", 10, [], seeded(4));
  assert.ok(onlyMovies.picked.every(({ title }) => title.type === "movie"));
  ok("con filtro de tipo respeta el tipo");

  // Sin historial: lo mejor puntuado de varias épocas, no lo más reciente.
  const fresh = await pickDeck(EMPTY_PROFILE, "all", 20, [], seeded(5));
  const freshTitles = fresh.picked.map(({ title }) => title);
  assert.equal(freshTitles.length, 20);
  assert.equal(fresh.personalized, false);
  assert.ok(
    decades(freshTitles).size >= 4,
    `variedad de décadas (${[...decades(freshTitles)].join(", ")})`,
  );
  assert.ok(maxPerDecade(freshTitles) <= 6, "sin década dominante");
  const recent = freshTitles.filter((title) => (decadeOf(title) ?? 0) >= 2020).length;
  assert.ok(recent <= 6, `no es todo lo reciente (${recent} de 20 son de 2020 en adelante)`);
  assert.ok(freshTitles.every((title) => !title.releaseDate || title.releaseDate <= now));
  ok(`sin historial → ${decades(freshTitles).size} décadas, ${recent} de 20 de 2020 en adelante`);

  // Lo que no le gustó resta: un candidato parecido a una semilla negativa baja de puntaje.
  const stats = await getKeywordStats();
  const inSeeds = new Set(ids(thrillers));
  const sample = catalog.find((title) => !inSeeds.has(String(title._id)) && isThriller(title))!;
  const bad = makeProfile([seed(thrillers[0], 2)], [seed(thrillers[5], 2)]);
  const good = makeProfile([seed(thrillers[0], 2)]);
  const withNegative = scoreNet(sample, bad.positives, bad.negatives, 0.5, stats).score;
  const without = scoreNet(sample, good.positives, [], 0, stats).score;
  assert.ok(
    withNegative < without,
    `lo parecido a lo que calificó mal baja (${without} → ${withNegative})`,
  );
  ok(`una semilla negativa resta puntaje (${without} → ${withNegative})`);

  // pickDiverse con poco para elegir: completa en vez de devolver un mazo corto.
  const oneDecade = catalog
    .filter((title) => decadeOf(title) === 2020)
    .slice(0, 12)
    .map(qualityCandidate);
  assert.equal(pickDiverse(oneDecade, 10, { random: seeded(6) }).length, 10);
  ok("con todo de una década igual completa el mazo (no lo deja corto)");

  // ---------------------------------------------------------------- ¿Qué veo hoy?
  section("3. ¿Qué veo hoy?");
  const answers = { type: "movie", mood: "intriga", time: "normal" } as const;
  const firstMains = new Set<string>();
  let because = 0;
  for (let run = 0; run < 12; run++) {
    const result = await pickTonight(undefined, answers, {
      profile: fan,
      random: seeded(100 + run),
    });
    const all = [result.data.main, ...result.data.alternatives].filter(Boolean);
    assert.ok(result.data.main);
    assert.ok(
      all.every((card) => !fanSeeds.has(card!.id)),
      "nada ya visto",
    );
    assert.equal(new Set(all.map((card) => card!.id)).size, all.length, "sin repetidos");
    firstMains.add(result.data.main!.id);
    if (result.meta.because) {
      because++;
      assert.ok(result.meta.because.text.includes(result.meta.because.title));
      assert.ok(
        fanSeeds.has(result.meta.because.titleId),
        "la semilla es algo que el usuario marcó",
      );
    }
  }
  assert.ok(
    firstMains.size >= 3,
    `varía el principal entre corridas (${firstMains.size} distintos en 12)`,
  );
  ok(`varía entre corridas: ${firstMains.size} principales distintos en 12 corridas`);
  assert.ok(because >= 8, `explica por qué (${because} de 12 con "because")`);
  const example = await pickTonight(undefined, answers, { profile: fan, random: seeded(100) });
  ok(`explica el porqué: "${example.meta.because?.text}" (${because} de 12 corridas)`);

  const noHistory = await pickTonight(undefined, answers, {
    profile: EMPTY_PROFILE,
    random: seeded(7),
  });
  assert.ok(noHistory.data.main);
  assert.equal(noHistory.meta.because, null);
  ok("sin historial funciona y no inventa un porqué (because = null)");

  const excluded = [result0(example)].flat();
  const again = await pickTonight(
    undefined,
    { ...answers, exclude: excluded },
    { profile: fan, random: seeded(100) },
  );
  assert.ok(
    [again.data.main, ...again.data.alternatives].every((card) => !excluded.includes(card!.id)),
  );
  ok("respeta `exclude` ('Dame otra' no repite)");

  // Sin ser personal, las 3 respuestas se cumplen igual: todo es de intriga y de duración normal si hay suficientes.
  assert.ok(example.meta.exact >= 1);
  ok(`cumple las respuestas (${example.meta.exact} exactos)`);

  // ---------------------------------------------------------------- con un usuario real de dev (solo lectura)
  section("4. Usuario real de dev (solo lectura): Recomendados y perfil");
  const [top] = await Rating.aggregate<{ _id: string; n: number }>([
    { $group: { _id: "$userId", n: { $sum: 1 } } },
    { $sort: { n: -1 } },
    { $limit: 1 },
  ]);
  const profile = await getTasteProfile(top._id);
  assert.ok(profile.positives.length > 0);
  const recommended = await recommendFor(top._id, undefined, 10);
  const seen = new Set(profile.seen);
  assert.ok(
    recommended.titles.every((title) => !seen.has(String(title._id))),
    "Recomendados sin lo visto",
  );
  assert.ok(recommended.titles.every((title) => !title.releaseDate || title.releaseDate <= now));
  const repeat = await recommendFor(top._id, undefined, 10);
  assert.deepEqual(ids(repeat.titles), ids(recommended.titles), "Recomendados es determinista");
  ok(
    `perfil real: ${profile.positives.length} positivas, ${profile.negatives.length} negativas, ${profile.seen.length} vistas; ` +
      `Recomendados: ${recommended.titles.length} títulos`,
  );
  const realDeck = await pickDeck(profile, "all", 20);
  const touched = new Set(profile.marked);
  assert.ok(realDeck.picked.every(({ title }) => !touched.has(String(title._id))));
  ok(
    `mazo real: ${realDeck.picked.length} tarjetas, ninguna ya tocada, ${decades(realDeck.picked.map(({ title }) => title)).size} décadas`,
  );

  // ---------------------------------------------------------------- rendimiento
  section("5. Rendimiento");
  const heavy = makeProfile(
    Array.from({ length: 40 }, (_, i) => seed(catalog[i % catalog.length], 1 + (i % 3) * 0.5)),
    Array.from({ length: 15 }, (_, i) => seed(catalog[(i * 7) % catalog.length], 1.5)),
  );
  const timings: number[] = [];
  for (let i = 0; i < 5; i++) {
    const start = performance.now();
    await pickDeck(heavy, "all", 20);
    timings.push(performance.now() - start);
  }
  const sorted = [...timings].sort((a, b) => a - b);
  console.log(
    `  mazo con 40 positivas y 15 negativas, ${catalog.length} títulos en dev: ${sorted.map((t) => Math.round(t)).join(", ")} ms (mediana ${Math.round(sorted[2])} ms)`,
  );
  // Puntuar el tope de candidatos (600) con el tope de semillas, que es lo que crece con el catálogo.
  const pool = Array.from({ length: 600 }, (_, i) => catalog[i % catalog.length]);
  const startScoring = performance.now();
  for (const title of pool) scoreNet(title, heavy.positives, heavy.negatives, 0.5, stats);
  const scoringMs = performance.now() - startScoring;
  console.log(
    `  puntuar 600 candidatos contra 40+15 semillas (el tope con ~2.500 títulos): ${Math.round(scoringMs)} ms de CPU`,
  );
  assert.ok(scoringMs < 500, "el cálculo de puntajes tiene que ser de décimas de segundo");
  ok(
    "el cálculo es de décimas de segundo; el resto es la consulta a Mongo (ver DF70 para la estimación en prod)",
  );

  console.log("\n[probar] todo bien");
}

// Los ids que mostró una corrida (principal y alternativas), para probar `exclude`.
function result0(result: Awaited<ReturnType<typeof pickTonight>>): string[] {
  return [result.data.main, ...result.data.alternatives].flatMap((card) => (card ? [card.id] : []));
}

run()
  .catch((error: unknown) => {
    console.error(
      "[probar] falló:",
      error instanceof Error ? (error.stack ?? error.message) : error,
    );
    process.exitCode = 1;
  })
  .finally(() => disconnectMongoDB());
