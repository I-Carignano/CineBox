// Prueba del asistente con Groq MOCKEADO (npm run probar:asistente, DF68). No hace ningún pedido a Groq: reemplaza
// fetch por un "modelo" de mentira que responde lo que el prompt le pide (consulta la herramienta que corresponde y
// redacta con lo que ella devuelve). Lo real que se prueba es el código nuestro: el loop, el historial, las
// exclusiones, el reintento de respuesta vacía y las herramientas contra la base de MONGODB_URI (SOLO LECTURA; usar
// peliculas-dev). Reproduce la charla que falló en producción:
//   1) "hola, como va? necesito una recomendacion para hoy"
//   2) "me gusta mucho Prisoners, Interestelar, Nightcrawler... algo tirando a Prisoners, Seven, El Zodiaco"
// y comprueba lo de DF68: nombres alternativos (Nightcrawler → Primicia mortal, Seven → Se7en), que no se recomiende lo
// nombrado, lo no estrenado ni lo de pocos votos, y que la respuesta nunca arranque con la lista.
// Necesita que peliculas-dev tenga `alternativeTitles` (npm run resync:tmdb).
import "dotenv/config";
import assert from "node:assert/strict";

process.env.GROQ_API_KEY = "mock-sin-red"; // para que el asistente "esté habilitado"; nunca sale de este proceso
delete process.env.GROQ_FALLBACK_MODEL;

const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";
// "Intriga" = Prisoners, "Nightcrawler" = "Primicia mortal" y "Seven" = "Se7en" en el catálogo.
const SEED_NAMES = ["Prisoners", "Interestelar", "Intriga", "Nightcrawler", "Seven", "El Zodiaco"];
const FIRST_TURN = "hola, como va? necesito una recomendacion para hoy";
const SECOND_TURN = `me gusta mucho ${SEED_NAMES.join(", ")}... algo tirando a Prisoners`;

type Message = { role: string; content: string | null; tool_calls?: unknown[] };
interface Body {
  messages: Message[];
  tools?: unknown[];
}

// ---- El modelo de mentira ----
let groqCalls = 0;
let emptyAnswers = 0; // cuántas respuestas vacías debe dar antes de contestar bien
let listFirstAnswers = 0; // cuántas respuestas que arrancan con la lista debe dar antes de contestar bien
let forgetfulSeeds: string[] | null = null; // un modelo que se olvida de pasar a titulos_parecidos todo lo que nombró
let toolOverride: { name: string; args: Record<string, unknown> } | null = null; // qué herramienta "elige" el modelo
let injected: string[] = []; // títulos que el modelo mete en la lista por su cuenta (copiados del historial o de memoria)
let stubborn = false; // lo sigue haciendo aunque se le pida que los saque
let markdown = false; // escribe *cursivas* y **negritas**
let lastToolResult: Record<string, unknown> = {};
const seenByModel: string[] = []; // los títulos que alguna herramienta le dio al modelo
const requests: Body[] = [];

function fakeModel(body: Body): { content: string | null; tool_calls?: unknown[] } {
  const lastUser = body.messages.map((m) => m.role).lastIndexOf("user");
  const text = body.messages[lastUser].content ?? "";
  const toolResults = body.messages.slice(lastUser + 1).filter((m) => m.role === "tool");

  if (emptyAnswers > 0 && toolResults.length > 0) {
    emptyAnswers--;
    return { content: "" }; // como el gpt-oss que gasta todo en razonar
  }
  if (toolResults.length === 0 && body.tools) {
    const named = forgetfulSeeds ?? SEED_NAMES.filter((name) => text.includes(name));
    const call =
      toolOverride ??
      (named.length > 0
        ? { name: "titulos_parecidos", args: { titulos: named, limite: 5 } }
        : { name: "recomendar", args: { limite: 5 } });
    return {
      content: null,
      tool_calls: [
        {
          id: `call_${groqCalls}`,
          type: "function",
          function: { name: call.name, arguments: JSON.stringify(call.args) },
        },
      ],
    };
  }
  if (toolResults.length === 0) return { content: "" };
  lastToolResult = JSON.parse(toolResults.at(-1)!.content ?? "{}") as Record<string, unknown>;
  const titles = (lastToolResult.titulos ?? []) as {
    titulo: string;
    anio: number | null;
    motivos?: string[];
  }[];
  seenByModel.push(...titles.map(({ titulo }) => titulo));
  const lines = titles.map(
    ({ titulo, anio, motivos }) =>
      `- ${titulo} (${anio ?? "s/f"}): ${motivos?.[0] ?? "muy bien puntuada"}`,
  );
  const retrying =
    body.messages.at(-1)?.role === "system" && body.messages.at(-1)?.content?.includes("Reescribí");
  if (injected.length > 0 && (!retrying || stubborn))
    lines.push(...injected.map((name) => `- ${name} (2000): la copié de la charla`));
  const hello = text.includes("hola") ? "¡Hola, todo bien! " : "";
  if (listFirstAnswers > 0) {
    listFirstAnswers--;
    return { content: lines.join("\n") }; // como la charla que falló: solo la lista
  }
  const intro = markdown
    ? "Me basé en *Prisoners* y **Se7en**. Mirá:"
    : "Me basé en lo que nombraste o calificaste alto. Mirá:";
  return {
    content: `${hello}${intro}\n${lines.join("\n")}\nSi querés, te cuento más de alguna.`,
  };
}

const realFetch = globalThis.fetch;
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input instanceof Request ? input.url : input);
  if (url !== GROQ_URL) throw new Error(`Prueba sin red: se intentó llamar a ${url}`);
  groqCalls++;
  const body = JSON.parse(String(init?.body)) as Body;
  requests.push(body);
  const message = fakeModel(body);
  return new Response(JSON.stringify({ choices: [{ message }] }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}) as typeof fetch;

// ---- Prueba ----
const { connectMongoDB, disconnectMongoDB } = await import("../src/config/db.js");
const { runAgent } = await import("../src/agent/agent.js");
const { default: Rating } = await import("../src/models/Rating.js");
const { findActiveTitlesByIds, findTitlesByNames, findTopTitles, MIN_VOTES_TO_RECOMMEND } =
  await import("../src/services/titles.service.js");
const { findSimilar } = await import("../src/services/similar.service.js");
const { startOfTomorrowArgentina } = await import("../src/lib/argentina-date.js");

type History = Parameters<typeof runAgent>[0];
const ok = (message: string) => console.log(`  ✔ ${message}`);
const startsList = (line: string) => line.trimStart().startsWith("- ");

await connectMongoDB();
try {
  // Un usuario con calificaciones altas, para que `recomendar` tenga semillas.
  const [top] = await Rating.aggregate<{ _id: unknown }>([
    { $match: { score: { $gte: 4 } } },
    { $group: { _id: "$userId", n: { $sum: 1 } } },
    { $sort: { n: -1 } },
    { $limit: 1 },
  ]);
  assert.ok(top, "No hay un usuario con calificaciones de 4 o más en esta base");
  const userId = String(top._id);
  const seedIds = (await findTitlesByNames(SEED_NAMES)).flatMap((t) => (t ? [String(t._id)] : []));
  const ids = (titles: { id: string }[]) => titles.map((t) => t.id);
  const nonList = (reply: string) => reply.split("\n").filter((l) => l.trim() && !startsList(l));

  console.log("1) Primer pedido: saludo + recomendación");
  const first = await runAgent([{ role: "user", content: FIRST_TURN }], userId);
  assert.ok(nonList(first.reply).length >= 2, "tiene que haber texto además de la lista");
  assert.ok(!startsList(first.reply.split("\n")[0]), "arranca con texto, no con la lista");
  assert.ok(first.titles.length > 0, "trae tarjetas");
  ok(`texto + ${first.titles.length} títulos`);

  console.log(
    "2) Reproducción del bug: mismo pedido SIN los ids de lo ya mostrado → repite la lista",
  );
  const withoutIds: History = [
    { role: "user", content: FIRST_TURN },
    { role: "assistant", content: first.reply },
    { role: "user", content: "otra recomendación, por favor" },
  ];
  const repeated = await runAgent(withoutIds, userId);
  assert.deepEqual(
    ids(repeated.titles),
    ids(first.titles),
    "sin exclusión sale exactamente lo mismo",
  );
  ok("antes del arreglo: misma lista (recomendar es determinista)");

  console.log("3) Con los ids de las tarjetas: otra lista, sin repetir");
  const withIds: History = [
    { role: "user", content: FIRST_TURN },
    { role: "assistant", content: first.reply, titleIds: ids(first.titles) },
    { role: "user", content: "otra recomendación, por favor" },
  ];
  const another = await runAgent(withIds, userId);
  assert.ok(another.reply.trim().length > 0);
  for (const id of ids(another.titles)) assert.ok(!ids(first.titles).includes(id), `repite ${id}`);
  ok(`${another.titles.length} títulos nuevos, ninguno de los ${first.titles.length} anteriores`);

  console.log("4) Segundo pedido de la charla real: semillas con titulos_parecidos");
  const secondHistory: History = [
    { role: "user", content: FIRST_TURN },
    { role: "assistant", content: first.reply, titleIds: ids(first.titles) },
    { role: "user", content: SECOND_TURN },
  ];
  const second = await runAgent(secondHistory, userId);
  assert.ok(second.reply.trim().length > 0 && nonList(second.reply).length >= 2, "texto no vacío");
  const sent = requests.at(-2)!; // lo que viajó a Groq en la vuelta con el pedido nuevo
  assert.equal(sent.messages.at(-1)?.content, SECOND_TURN, "el mensaje nuevo viaja último");
  assert.ok(
    sent.messages.some((m) => m.role === "assistant"),
    "y el historial va delante",
  );
  assert.ok(
    requests.every((r) => r.messages.every((m) => !("titleIds" in m))),
    "los ids de tarjetas no viajan a Groq",
  );
  const seeds = (lastToolResult.semillas ?? []) as { titulo: string }[];
  assert.equal(
    seeds.length,
    5,
    "Prisoners e Intriga son el mismo título: Prisoners, Interestelar, Primicia mortal, Se7en y Zodíaco",
  );
  assert.deepEqual(lastToolResult.noEncontrados, [], "todos están en CineBox");
  for (const id of ids(second.titles)) {
    assert.ok(!seedIds.includes(id), "no recomienda lo que nombró");
    assert.ok(!ids(first.titles).includes(id), "no repite lo ya recomendado");
  }
  assert.notDeepEqual(ids(second.titles), ids(first.titles), "otra respuesta");
  ok(
    `${seeds.length} semillas, ${second.titles.length} títulos distintos a los anteriores y a los nombrados`,
  );

  console.log(
    "5) Nombres alternativos: Nightcrawler → Primicia mortal, Seven → Se7en, El Zodiaco → Zodíaco",
  );
  const [night, seven, zodiac] = await findTitlesByNames(["Nightcrawler", "Seven", "El Zodiaco"]);
  assert.equal(night?.title, "Primicia mortal");
  assert.ok(seven?.title.startsWith("Se7en"), `Seven resolvió ${seven?.title}`);
  assert.equal(zodiac?.title, "Zodíaco");
  ok(`${night?.title} · ${seven?.title} · ${zodiac?.title}`);

  console.log(
    "6) Un modelo que se olvida de una semilla igual no recomienda lo que el usuario nombró",
  );
  const forgetful: History = [
    {
      role: "user",
      content: "me gustó Primicia mortal y Se7en, algo tirando a Prisoners y Zodiac",
    },
  ];
  const control = await findSimilar({
    seeds: (await findTitlesByNames(["Prisoners", "Zodiac"])).map((title) => ({ title: title! })),
    limit: 20,
  });
  forgetfulSeeds = ["Prisoners", "Zodiac"]; // el "modelo" no pasa Primicia mortal ni Se7en
  const forgot = await runAgent(forgetful, userId);
  forgetfulSeeds = null;
  const namedIds = [night, seven].map((t) => String(t?._id));
  assert.ok(
    control.some(({ title }) => namedIds.includes(String(title._id))),
    "control: sin la exclusión, esos títulos sí salen entre los parecidos",
  );
  for (const id of ids(forgot.titles))
    assert.ok(!namedIds.includes(id), "recomendó algo que nombró");
  ok(`${forgot.titles.length} títulos y ninguno de los nombrados`);

  console.log("7) Sin estrenos futuros ni títulos de pocos votos");
  const tomorrow = startOfTomorrowArgentina();
  const everything = await findTopTitles({ excludeIds: [], recommendable: false, limit: 1000 });
  const recommendable = await findTopTitles({ excludeIds: [], recommendable: true, limit: 1000 });
  assert.ok(
    everything.some((t) => t.releaseDate && t.releaseDate >= tomorrow),
    "control: hay futuros",
  );
  assert.ok(
    everything.some((t) => (t.tmdbVotes ?? 9999) < MIN_VOTES_TO_RECOMMEND),
    "control: hay de pocos votos",
  );
  for (const t of recommendable) {
    assert.ok(!t.releaseDate || t.releaseDate < tomorrow, `${t.title} no se estrenó`);
    assert.ok((t.tmdbVotes ?? Infinity) >= MIN_VOTES_TO_RECOMMEND, `${t.title} tiene pocos votos`);
  }
  const shown = [...first.titles, ...another.titles, ...second.titles, ...forgot.titles];
  const shownTitles = await findActiveTitlesByIds(ids(shown));
  for (const t of shownTitles) {
    assert.ok(!t.releaseDate || t.releaseDate < tomorrow, `${t.title}: no estrenado`);
    assert.ok((t.tmdbVotes ?? Infinity) >= MIN_VOTES_TO_RECOMMEND, `${t.title}: pocos votos`);
  }
  ok(`${recommendable.length} de ${everything.length} son recomendables; todo lo mostrado cumple`);

  console.log(
    "8) Una respuesta que arranca con la lista se reintenta una vez y sale con frase de entrada",
  );
  groqCalls = 0;
  listFirstAnswers = 1;
  const framed = await runAgent([{ role: "user", content: FIRST_TURN }], userId);
  assert.ok(!startsList(framed.reply.split("\n")[0]), "no arranca con la lista");
  assert.equal(groqCalls, 3, "recomendar + lista primero + reintento");
  for (const reply of [first.reply, another.reply, second.reply, forgot.reply, framed.reply]) {
    const lines = reply.split("\n").filter((l) => l.trim());
    assert.ok(!startsList(lines[0]) && !startsList(lines.at(-1)!), "frase de entrada y de cierre");
  }
  ok("todas las respuestas arrancan y cierran con una frase");

  console.log("9) Respuesta vacía: se reintenta UNA vez pidiendo que redacte");
  groqCalls = 0;
  emptyAnswers = 1;
  const retried = await runAgent([{ role: "user", content: FIRST_TURN }], userId);
  assert.ok(retried.reply.length > 0 && !retried.reply.startsWith("No pude armar"), "redactó");
  assert.equal(groqCalls, 3, "recomendar + vacío + reintento");
  ok(`texto del modelo en el segundo intento (${groqCalls} vueltas)`);

  console.log("10) Vacía dos veces: aviso genérico, sin más reintentos");
  groqCalls = 0;
  emptyAnswers = 2;
  const gaveUp = await runAgent([{ role: "user", content: FIRST_TURN }], userId);
  assert.ok(gaveUp.reply.startsWith("No pude armar una respuesta"));
  assert.equal(groqCalls, 3, "no insiste más de una vez");
  ok("aviso genérico después de un solo reintento");

  console.log(
    '11) "dame otras" con buscar_titulos: ni repetidos ni nombrados, ni en las tarjetas ni en el texto',
  );
  const turnOne = await runAgent([{ role: "user", content: SECOND_TURN }], userId);
  const turnOneIds = ids(turnOne.titles);
  assert.ok(turnOneIds.length > 0);
  const othersHistory: History = [
    { role: "user", content: SECOND_TURN },
    { role: "assistant", content: turnOne.reply, titleIds: turnOneIds },
    { role: "user", content: "dame otras" },
  ];
  const blockedIds = [...turnOneIds, ...seedIds];
  const blockedNames = (await findActiveTitlesByIds(blockedIds)).flatMap((t) => [
    t.title,
    t.originalTitle ?? t.title,
  ]);
  // Control: sin el filtro, el listado de las mejores SÍ trae repetidos y nombrados.
  const { searchTitlesForAssistant } = await import("../src/services/titles.service.js");
  const unfiltered = await searchTitlesForAssistant({ limit: 40 });
  assert.ok(
    unfiltered.data.some((t) => blockedIds.includes(String(t._id))),
    "control: el listado sin filtro trae repetidos o nombrados",
  );
  seenByModel.length = 0;
  toolOverride = { name: "buscar_titulos", args: { limite: 10 } };
  const others = await runAgent(othersHistory, userId);
  toolOverride = null;
  assert.ok(others.titles.length > 0, "tiene tarjetas");
  for (const title of others.titles)
    assert.ok(!blockedIds.includes(title.id), `tarjeta repetida: ${title.title}`);
  for (const name of blockedNames)
    assert.ok(!others.reply.includes(name), `el texto menciona ${name}`);
  for (const name of blockedNames) assert.ok(!seenByModel.includes(name), `el modelo vio ${name}`);
  ok(
    `${others.titles.length} tarjetas nuevas; el modelo ni vio los ${blockedIds.length} repetidos o nombrados`,
  );

  console.log("12) Red de seguridad: un modelo que mete repetidos y nombrados por su cuenta");
  const intruders = [turnOne.titles[0].title, "Se7en: Los Siete Pecados Capitales"];
  injected = intruders;
  groqCalls = 0;
  toolOverride = { name: "buscar_titulos", args: { limite: 5 } };
  const mended = await runAgent(othersHistory, userId); // al reintentar, los saca
  assert.equal(groqCalls, 3, "buscar + respuesta con repetidos + reintento");
  for (const name of intruders) assert.ok(!mended.reply.includes(name), `quedó ${name}`);
  groqCalls = 0;
  stubborn = true;
  const stripped = await runAgent(othersHistory, userId); // insiste: el código los saca
  toolOverride = null;
  injected = [];
  stubborn = false;
  assert.equal(groqCalls, 3, "un solo reintento");
  for (const name of intruders) assert.ok(!stripped.reply.includes(name), `quedó ${name}`);
  for (const title of stripped.titles)
    assert.ok(!blockedIds.includes(title.id), `tarjeta repetida: ${title.title}`);
  assert.ok(stripped.reply.split("\n").filter(startsList).length > 0, "las líneas buenas quedan");
  ok("con reintento y, si insiste, sacados del texto y de las tarjetas");

  console.log("13) Sin asteriscos: el texto llega sin markdown");
  markdown = true;
  const plain = await runAgent([{ role: "user", content: FIRST_TURN }], userId);
  markdown = false;
  assert.ok(!plain.reply.includes("*"), "quedaron asteriscos");
  assert.ok(plain.reply.includes("Prisoners") && plain.reply.includes("Se7en"));
  ok("*Prisoners* y **Se7en** salen sin asteriscos");

  console.log(
    "14) Excepción: si pregunta por un título concreto, la búsqueda por nombre no lo filtra",
  );
  toolOverride = { name: "buscar_titulos", args: { query: "Se7en", limite: 3 } };
  const asked = await runAgent([{ role: "user", content: "contame de Se7en" }], userId);
  toolOverride = null;
  assert.ok(
    asked.titles.some((t) => t.id === String(seven?._id)),
    "Se7en tiene que aparecer aunque lo haya nombrado",
  );
  ok("Se7en aparece cuando el usuario lo pregunta");

  console.log("\nTodo bien: 0 pedidos reales a Groq.");
} finally {
  globalThis.fetch = realFetch;
  await disconnectMongoDB();
}
