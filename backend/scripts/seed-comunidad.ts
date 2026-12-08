// Usuarios demo para la comunidad (npm run seed:comunidad, DF77 y DF80): suma 21 usuarios de rol "user" con calificaciones,
// "Me gusta", "Para ver", reseñas y listas públicas, para que la comunidad, el ranking de críticos y las
// recomendaciones no se vean vacíos. No crea modelos ni colecciones nuevas: usa Rating, List y la colección "user" de
// Better Auth (el alta se hace con signUpEmail, que hashea la contraseña, igual que seed.ts).
// - Cómo se reconocen: email "<usuario>@demo.cinebox.local" y el campo `demo: true` en el documento del usuario.
//   Nunca se tocan los 3 usuarios de prueba ni ningún otro usuario real.
// - Contraseña: UNA para todos, de la variable SEED_DEMO_PASSWORD (si no está, el script falla; no se guarda en
//   ningún archivo).
// - Gustos: cada usuario tiene 1 o 2 perfiles (thriller/crimen, ciencia ficción, animación/familia, superhéroes,
//   clásicos, cine argentino y latino, terror, comedia, drama de autor, series). Califica más alto lo que cae en sus
//   perfiles y más bajo lo demás, así las recomendaciones se mezclan. La cantidad de títulos vistos de cada uno
//   (de 5 a ~600) cubre los niveles 1 a 7 de DF77, y tres usuarios más (DF80, ~900, ~1.300 y ~1.900 vistos) completan
//   los niveles 8 a 10 (Cinéfilo experimentado, Cinéfilo veterano y Leyenda del cineclub), para poder entrar con un
//   usuario de cada nivel y ver su ícono. Si la base tiene pocos títulos activos (dev tiene ~186) el tope baja: esos tres
//   se crean con el máximo posible (92 % de los activos) y el script avisa qué nivel no se alcanza, sin fallar.
// - Reseñas: de 15 a 20 por usuario (todas las que pueda si calificó menos), sobre títulos que calificó, con texto
//   armado según puntaje, género y gusto (seed-comunidad-resenas.ts) y cerca del 10 % con spoilers marcados.
// - Todo es determinístico (mismo usuario, mismas elecciones) y las fechas se reparten en los últimos 6 meses.
// - Listas: deja 10 listas públicas EN TOTAL en la base (suma solo las que faltan, de usuarios demo).
// Idempotente: un usuario que ya existe se saltea, uno con calificaciones no recibe más y una lista con el mismo
// nombre y dueño no se repite. Se puede correr las veces que haga falta.
// Opciones: --reset borra SOLO los datos de los usuarios demo (usuario, cuentas, sesiones, calificaciones y listas) y
// los vuelve a crear; --dry-run muestra qué haría sin escribir ni esperar.
// Antes de escribir imprime el nombre de la base y espera 5 segundos (Ctrl+C si no es la que esperabas).
// Producción: MONGODB_URI="<uri de prod>" SEED_DEMO_PASSWORD="<clave>" npm run seed:comunidad -- --dry-run, y
// después sin --dry-run (los valores solo en la terminal; dotenv no pisa variables que ya están en el entorno).
import "dotenv/config";
import mongoose, { Types } from "mongoose";
import { auth } from "../src/lib/auth.js";
import { connectMongoDB, disconnectMongoDB } from "../src/config/db.js";
import Title from "../src/models/Title.js";
import Rating from "../src/models/Rating.js";
import List from "../src/models/List.js";
import { composeReview } from "./seed-comunidad-resenas.js";
import { LEVELS, getProfileCounts, levelFor } from "../src/services/profile.service.js";

const DRY_RUN = process.argv.includes("--dry-run");
const RESET = process.argv.includes("--reset");
const WAIT_SECONDS = 5;
const DEMO_DOMAIN = "demo.cinebox.local";
const PUBLIC_LISTS_TOTAL = 10;
const INSERT_BATCH = 500; // calificaciones por insertMany (Atlas: lotes en vez de un solo insert enorme)
const REVIEWS_MIN = 15; // reseñas por usuario: de 15 a 20
const REVIEWS_MAX = 20;
const SPOILER_SHARE = 0.1; // cerca del 10 % de las reseñas con spoilers marcados
const MAX_WATCHED_SHARE = 0.92; // nadie ve más del 92 % de los títulos activos (queda algo para "Para ver")
const DAY = 24 * 60 * 60 * 1000;

// ---------- Aleatoriedad determinística ----------

function hashString(text: string): number {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function makeRng(seed: string): () => number {
  let state = hashString(seed) || 1;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(items: T[], rng: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

const daysAgo = (days: number): Date => new Date(Date.now() - days * DAY);
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const roundHalf = (value: number) => Math.round(value * 2) / 2;
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

// ---------- Títulos y perfiles de gusto ----------

interface TitleRow {
  _id: Types.ObjectId;
  tmdbId: number | null;
  type: "movie" | "series";
  title: string;
  genres: string[];
  releaseDate?: Date;
  directors?: string[];
  keywords: string[];
  originCountries: string[];
  originalLanguage?: string;
  tmdbRating?: number;
}

type ProfileKey =
  | "thriller"
  | "scifi"
  | "animacion"
  | "superheroes"
  | "clasicos"
  | "latino"
  | "terror"
  | "comedia"
  | "autor"
  | "series";

const LATAM = [
  "Argentina",
  "México",
  "España",
  "Chile",
  "Uruguay",
  "Colombia",
  "Brasil",
  "Perú",
  "Venezuela",
];
const hasGenre = (title: TitleRow, ...genres: string[]) =>
  genres.some((genre) => title.genres.includes(genre));

const PROFILES: Record<ProfileKey, { label: string; test: (title: TitleRow) => boolean }> = {
  thriller: {
    label: "thriller y crimen",
    test: (t) => hasGenre(t, "suspenso", "crimen", "misterio"),
  },
  scifi: { label: "ciencia ficción", test: (t) => hasGenre(t, "ciencia_ficcion") },
  animacion: { label: "animación y familia", test: (t) => hasGenre(t, "animacion", "familia") },
  superheroes: {
    label: "superhéroes",
    test: (t) =>
      t.keywords.some((k) => /superhero|marvel cinematic|dc universe|dc comics/i.test(k)),
  },
  // Antes de 1980; si en la base hay muy pocos, se amplía (ver buildPools).
  clasicos: {
    label: "clásicos",
    test: (t) => Boolean(t.releaseDate && t.releaseDate < new Date("1980-01-01")),
  },
  latino: {
    label: "cine argentino y latino",
    test: (t) => t.originalLanguage === "es" || t.originCountries.some((c) => LATAM.includes(c)),
  },
  terror: { label: "terror", test: (t) => hasGenre(t, "terror") },
  comedia: { label: "comedia", test: (t) => hasGenre(t, "comedia") },
  autor: {
    label: "drama de autor",
    test: (t) =>
      hasGenre(t, "drama") &&
      !hasGenre(t, "accion", "ciencia_ficcion", "fantasia", "animacion", "aventura", "familia") &&
      (t.tmdbRating ?? 0) >= 7.2,
  },
  series: { label: "series", test: (t) => t.type === "series" },
};

type Pools = Record<ProfileKey, TitleRow[]>;

function buildPools(titles: TitleRow[]): Pools {
  const pools = {} as Pools;
  for (const key of Object.keys(PROFILES) as ProfileKey[]) {
    pools[key] = titles.filter(PROFILES[key].test);
  }
  // Clásicos: si hay menos de 10 anteriores a 1980, se amplía hasta 1995 para que el perfil tenga de dónde elegir.
  if (pools.clasicos.length < 10) {
    pools.clasicos = titles.filter((t) => t.releaseDate && t.releaseDate < new Date("1995-01-01"));
  }
  return pools;
}

// ---------- Usuarios demo ----------

interface DemoUser {
  username: string;
  firstName: string;
  lastName: string;
  profiles: ProfileKey[];
  watched: number; // objetivo de títulos vistos
}

// Los vistos cubren los niveles de DF77: 1 (0–9): 5, 8 · 2 (10–49): 14, 27, 44 · 3 (50–99): 58, 85 · 4 (100–199): 120,
// 140, 165 · 5 (200–349): 210, 290, 330 · 6 (350–549): 380, 480 · 7 (550+): 560, 600, 620.
const BASE_USERS: DemoUser[] = [
  {
    username: "martinagomez",
    firstName: "Martina",
    lastName: "Gómez",
    profiles: ["terror", "thriller"],
    watched: 5,
  },
  {
    username: "joaquinbenitez",
    firstName: "Joaquín",
    lastName: "Benítez",
    profiles: ["comedia"],
    watched: 8,
  },
  {
    username: "camilasosa",
    firstName: "Camila",
    lastName: "Sosa",
    profiles: ["animacion"],
    watched: 14,
  },
  {
    username: "tomasherrera",
    firstName: "Tomás",
    lastName: "Herrera",
    profiles: ["superheroes", "scifi"],
    watched: 27,
  },
  {
    username: "julieta_acosta",
    firstName: "Julieta",
    lastName: "Acosta",
    profiles: ["series", "autor"],
    watched: 44,
  },
  {
    username: "nico_peralta",
    firstName: "Nicolás",
    lastName: "Peralta",
    profiles: ["latino"],
    watched: 58,
  },
  {
    username: "sofimedina",
    firstName: "Sofía",
    lastName: "Medina",
    profiles: ["autor", "clasicos"],
    watched: 85,
  },
  {
    username: "matiasquiroga",
    firstName: "Matías",
    lastName: "Quiroga",
    profiles: ["scifi"],
    watched: 120,
  },
  {
    username: "agus_ledesma",
    firstName: "Agustina",
    lastName: "Ledesma",
    profiles: ["comedia", "series"],
    watched: 140,
  },
  {
    username: "francodominguez",
    firstName: "Franco",
    lastName: "Domínguez",
    profiles: ["thriller", "superheroes"],
    watched: 165,
  },
  {
    username: "lucia_fernandez",
    firstName: "Lucía",
    lastName: "Fernández",
    profiles: ["autor", "latino"],
    watched: 210,
  },
  {
    username: "santivillalba",
    firstName: "Santiago",
    lastName: "Villalba",
    profiles: ["terror", "clasicos"],
    watched: 290,
  },
  {
    username: "flor_ibarra",
    firstName: "Florencia",
    lastName: "Ibarra",
    profiles: ["animacion", "series"],
    watched: 330,
  },
  {
    username: "brunoaguirre",
    firstName: "Bruno",
    lastName: "Aguirre",
    profiles: ["scifi", "thriller"],
    watched: 380,
  },
  {
    username: "caroduarte",
    firstName: "Carolina",
    lastName: "Duarte",
    profiles: ["clasicos", "autor"],
    watched: 480,
  },
  {
    username: "eze_rojas",
    firstName: "Ezequiel",
    lastName: "Rojas",
    profiles: ["superheroes", "scifi"],
    watched: 560,
  },
  {
    username: "paulacabrera",
    firstName: "Paula",
    lastName: "Cabrera",
    profiles: ["latino", "series"],
    watched: 600,
  },
  {
    username: "gonzanavarro",
    firstName: "Gonzalo",
    lastName: "Navarro",
    profiles: ["thriller", "clasicos"],
    watched: 620,
  },
];

// DF80: los tres niveles que la base de producción (2.540 títulos) sí alcanza y la de dev (186) no. Con pocos títulos
// se crean con el máximo posible en vez de repartirse (ver planUser).
// 8 (800–1.199): 920 · 9 (1.200–1.799): 1.300 · 10 (1.800+): 1.900.
const HIGH_USERS: DemoUser[] = [
  {
    username: "lautarocastro",
    firstName: "Lautaro",
    lastName: "Castro",
    profiles: ["autor", "thriller"],
    watched: 920,
  },
  {
    username: "valen_rios",
    firstName: "Valentina",
    lastName: "Ríos",
    profiles: ["scifi", "series"],
    watched: 1300,
  },
  {
    username: "ramirosalinas",
    firstName: "Ramiro",
    lastName: "Salinas",
    profiles: ["clasicos", "latino"],
    watched: 1900,
  },
];

const USERS: DemoUser[] = [...BASE_USERS, ...HIGH_USERS];

const emailOf = (username: string) => `${username}@${DEMO_DOMAIN}`;

// ---------- Reseñas ----------

interface DemoReview {
  username: string;
  tmdbId: number | null;
  type: "movie" | "series";
  name: string; // título exacto, de respaldo si no está el tmdbId
  score: number;
  text: string;
  spoilers?: boolean;
}

const REVIEWS: DemoReview[] = [
  {
    username: "martinagomez",
    tmdbId: 694,
    type: "movie",
    name: "El resplandor",
    score: 4.5,
    text: "Me la había comido de spoiler por los memes y aun así me dejó helada. La tensión crece de a poquito, sin sustos baratos, y Nicholson está completamente fuera de control. No la veas sola de noche, te aviso.",
  },
  {
    username: "joaquinbenitez",
    tmdbId: 18785,
    type: "movie",
    name: "¿Qué Pasó Ayer?",
    score: 3.5,
    text: "Me reí un montón, sobre todo con el tigre en el baño. Eso sí, la fórmula se agota rápido y la segunda ya no pega igual. Para un viernes con los pibes está perfecta.",
  },
  {
    username: "camilasosa",
    tmdbId: 129,
    type: "movie",
    name: "El viaje de Chihiro",
    score: 5,
    text: "Lloré sin saber bien por qué. Cada escena parece pintada a mano y el mundo de los espíritus tiene una lógica propia que te atrapa de entrada. La veo cada tanto con mi sobrino y siempre descubro algo nuevo.",
  },
  {
    username: "tomasherrera",
    tmdbId: 24428,
    type: "movie",
    name: "Avengers: Los Vengadores",
    score: 4,
    text: "Cuando se juntan todos y la cámara da la vuelta en la batalla de Nueva York se me puso la piel de gallina. Pochoclo puro, sin vueltas, y justo por eso funciona tan bien.",
  },
  {
    username: "julieta_acosta",
    tmdbId: 1396,
    type: "series",
    name: "Breaking Bad",
    score: 5,
    spoilers: true,
    text: "Spoiler: el final de Walter en el laboratorio, despidiéndose de lo único que hizo bien en su vida, me dejó sin palabras. Y cómo Jesse sale manejando entre gritos... Una serie que te cambia la forma de mirar las otras.",
  },
  {
    username: "nico_peralta",
    tmdbId: null,
    type: "movie",
    name: "Nueve reinas",
    score: 5,
    text: "Cine argentino del bueno: guion redondo, ritmo bárbaro y Darín y Pauls en un duelo de mentirosos. La vi cinco veces y cada vez encuentro una pista que se me había pasado.",
  },
  {
    username: "sofimedina",
    tmdbId: 238,
    type: "movie",
    name: "El Padrino",
    score: 5,
    text: "Cine con mayúsculas. Cada plano está pensado, el bautismo intercalado con los asesinatos es de manual y Brando se roba la película con tres gestos. Hay que verla un domingo largo y sin el celular.",
  },
  {
    username: "matiasquiroga",
    tmdbId: 157336,
    type: "movie",
    name: "Interestelar",
    score: 4.5,
    text: "La parte del planeta del agua me tuvo con el corazón en la boca y la escena de los mensajes acumulados me hizo llorar de verdad. Un poco larga y explica de más hacia el final, pero la música de Zimmer se lleva todo.",
  },
  {
    username: "agus_ledesma",
    tmdbId: 2316,
    type: "series",
    name: "La Oficina",
    score: 4.5,
    text: "Humor incómodo del mejor. Michael Scott te da vergüenza ajena y a la vez no podés dejar de mirarlo. Ideal para maratonear con unos mates y desconectar de la semana.",
  },
  {
    username: "francodominguez",
    tmdbId: 807,
    type: "movie",
    name: "Se7en: Los Siete Pecados Capitales",
    score: 4.5,
    spoilers: true,
    text: "Spoiler: la caja del final. Esa escena en el descampado con Pitt gritando es de lo más angustiante que vi. Oscura, sucia y sin concesiones; no es para ver con ganas de algo liviano.",
  },
  {
    username: "lucia_fernandez",
    tmdbId: null,
    type: "movie",
    name: "Relatos salvajes",
    score: 4.5,
    text: "Seis historias y ninguna sobra. Te hace reír de nervios y después sentir culpa por haberte reído. Muy argentina, muy filosa, y con un humor negro que no se ve seguido.",
  },
  {
    username: "santivillalba",
    tmdbId: 348,
    type: "movie",
    name: "Alien: El Octavo Pasajero",
    score: 4.5,
    text: "Una nave, un bicho y claustrofobia total. Envejeció muy bien: la ambientación sigue siendo una referencia y Ripley es una de las grandes protagonistas del género.",
  },
  {
    username: "flor_ibarra",
    tmdbId: 10191,
    type: "movie",
    name: "Cómo Entrenar A Tu Dragón",
    score: 4,
    text: "Una peli de animación que te emociona sin ser empalagosa. Chimuelo es adorable y la música acompaña de maravilla. La vi con mi hermana chica y terminamos las dos con los ojos llorosos.",
  },
  {
    username: "brunoaguirre",
    tmdbId: 603,
    type: "movie",
    name: "Matrix",
    score: 4,
    spoilers: true,
    text: "Spoiler: cuando Neo esquiva las balas ya sabés que estás viendo algo que cambió el cine de acción. La primera es redonda; las secuelas, bueno, mejor no hablar. Igual el cuarto de las pastillas es historia.",
  },
  {
    username: "caroduarte",
    tmdbId: 597,
    type: "movie",
    name: "Titanic",
    score: 3,
    spoilers: true,
    text: "Spoiler: había lugar en la puerta, che. Está bien hecha y los últimos cuarenta minutos son impresionantes, pero la historia de amor me parece más floja de lo que dice la fama. Sobrevalorada, para mí.",
  },
  {
    username: "eze_rojas",
    tmdbId: 1726,
    type: "movie",
    name: "Iron Man: El hombre de hierro",
    score: 4,
    text: "La que arrancó todo. Downey Jr. nació para este personaje y la primera media hora en la cueva es lo mejor de la película. Se siente fresca incluso después de tantas secuelas.",
  },
  {
    username: "paulacabrera",
    tmdbId: 70523,
    type: "series",
    name: "Dark",
    score: 4.5,
    text: "Hay que prestar atención y tener a mano el árbol genealógico, pero la recompensa es enorme. Un rompecabezas de viajes en el tiempo que cierra bien y encima suena increíble.",
  },
  {
    username: "gonzanavarro",
    tmdbId: 680,
    type: "movie",
    name: "Tiempos Violentos",
    score: 5,
    text: "Los diálogos más filosos del cine. La escena del baile, la del adrenalina, la del restaurante... cada una podría ser una película. Tarantino en su mejor momento.",
  },
  {
    username: "santivillalba",
    tmdbId: 6479,
    type: "movie",
    name: "Soy Leyenda",
    score: 2.5,
    spoilers: true,
    text: "Spoiler: el final de los infectados me dejó con gusto a poco. Arranca buenísima, con la ciudad vacía y la soledad del protagonista, pero se cae a pedazos cuando aparecen las criaturas de computadora.",
  },
  {
    username: "agus_ledesma",
    tmdbId: 1100,
    type: "series",
    name: "Cómo conocí a tu madre",
    score: 3,
    spoilers: true,
    text: "Spoiler: el final arruinó nueve temporadas. Las primeras son oro puro, con Barney a pleno, pero después se estira de más y el desenlace con la madre me pareció una traición.",
  },
];

// ---------- Listas públicas ----------

interface DemoList {
  profile: ProfileKey;
  name: string;
  description: string;
}

// Se suman en este orden hasta completar las 10 públicas en total.
const LISTS: DemoList[] = [
  {
    profile: "thriller",
    name: "Thrillers para no despegar los ojos",
    description:
      "Tensión de principio a fin: investigaciones, giros y finales que te dejan pensando.",
  },
  {
    profile: "scifi",
    name: "Ciencia ficción que te vuela la cabeza",
    description:
      "Viajes en el tiempo, inteligencias artificiales y mundos que dan para charlar horas.",
  },
  {
    profile: "animacion",
    name: "Animación para todas las edades",
    description:
      "Para ver en familia o solo, sin vergüenza: historias que emocionan a grandes y chicos.",
  },
  {
    profile: "latino",
    name: "Cine argentino y latino imperdible",
    description: "Lo mejor que se hace de este lado del mundo, con humor, bronca y mucho corazón.",
  },
  {
    profile: "superheroes",
    name: "Superhéroes para una tarde de pochoclo",
    description: "Capas, escudos y explosiones: lo mejor del género para desconectar.",
  },
  {
    profile: "terror",
    name: "Noche de terror: solo para valientes",
    description: "Apagá las luces y subí el volumen. Después no digas que no te avisamos.",
  },
  {
    profile: "comedia",
    name: "Comedias para reírse a carcajadas",
    description: "Para cortar la semana con amigos, mates y cero seriedad.",
  },
  {
    profile: "clasicos",
    name: "Clásicos que hay que ver al menos una vez",
    description: "Películas que marcaron época y todavía hoy se disfrutan como el primer día.",
  },
  {
    profile: "autor",
    name: "Dramas que te dejan pensando",
    description: "Historias humanas, silencios que pesan y finales para discutir en la sobremesa.",
  },
  {
    profile: "series",
    name: "Series para maratonear el finde",
    description: "Una temporada y ya no podés parar. Ideales para un fin de semana de sillón.",
  },
];

// ---------- Plan por usuario ----------

interface PlannedRating {
  title: TitleRow;
  score?: number;
  watched: boolean;
  liked: boolean;
  watchlist: boolean;
  review?: string;
  hasSpoilers: boolean;
  at: Date;
}

interface UserPlan {
  user: DemoUser;
  joinedAt: Date;
  ratings: PlannedRating[];
  watchedCount: number;
  cappedFrom?: number; // objetivo original si hubo que bajarlo por falta de títulos
}

function findTitle(titles: TitleRow[], review: DemoReview): TitleRow | undefined {
  const exact = review.tmdbId
    ? titles.find((t) => t.tmdbId === review.tmdbId && t.type === review.type)
    : undefined;
  return (
    exact ??
    titles.find(
      (t) => t.type === review.type && t.title.toLowerCase() === review.name.toLowerCase(),
    )
  );
}

function planUser(user: DemoUser, titles: TitleRow[], pools: Pools): UserPlan {
  const rng = makeRng(user.username);
  const cap = Math.floor(titles.length * MAX_WATCHED_SHARE);
  // Si la base tiene pocos títulos, los que pedían más que el tope se reparten entre el 75 % y el 100 % del tope
  // (así no quedan todos iguales y se mantiene el orden entre ellos).
  // El reparto es solo entre los usuarios base; los de DF80 piden más de lo que dev puede dar y toman el tope.
  const maxWanted = Math.max(...BASE_USERS.map((u) => u.watched));
  const isHigh = HIGH_USERS.includes(user);
  const target =
    user.watched <= cap || isHigh || maxWanted <= cap
      ? Math.min(user.watched, cap)
      : Math.round(cap * 0.75 + (cap * 0.25 * (user.watched - cap)) / (maxWanted - cap));

  const affinityIds = new Set<string>();
  for (const key of user.profiles) for (const t of pools[key]) affinityIds.add(String(t._id));
  const isAffinity = (t: TitleRow) => affinityIds.has(String(t._id));

  const joinedAt = daysAgo(110 + Math.floor(rng() * 90)); // se sumó hace 110 a 200 días
  const windowDays = Math.min(178, (Date.now() - joinedAt.getTime()) / DAY);
  const randomDate = () => daysAgo(0.1 + rng() * (windowDays - 0.1));

  // Reseñas del usuario: esos títulos siempre están entre los vistos.
  const chosen = new Map<string, PlannedRating>();
  for (const review of REVIEWS.filter((r) => r.username === user.username)) {
    const title = findTitle(titles, review);
    if (!title || chosen.size >= target) continue;
    chosen.set(String(title._id), {
      title,
      score: review.score,
      watched: true,
      liked: review.score >= 4.5,
      watchlist: false,
      review: review.text,
      hasSpoilers: Boolean(review.spoilers),
      at: randomDate(),
    });
  }

  // El resto de los vistos: la mayoría de sus perfiles y algo de variedad.
  const remaining = target - chosen.size;
  const share = target <= 60 ? 0.78 : 0.62;
  const rest = titles.filter((t) => !chosen.has(String(t._id)));
  const affinityPool = shuffle(rest.filter(isAffinity), rng);
  const otherPool = shuffle(
    rest.filter((t) => !isAffinity(t)),
    rng,
  );
  const fromAffinity = Math.min(affinityPool.length, Math.round(remaining * share));
  const picked = [
    ...affinityPool.slice(0, fromAffinity),
    ...otherPool.slice(0, remaining - fromAffinity),
  ];
  if (picked.length < remaining)
    picked.push(...affinityPool.slice(fromAffinity).slice(0, remaining - picked.length));

  for (const title of picked) {
    const liked = isAffinity(title);
    // Puntaje: la nota de TMDB (0–10) llevada a 0,5–5, más alto si es de su gusto y más bajo si no.
    const base = (title.tmdbRating ?? 6.5) / 2;
    const noise = (rng() - 0.5) * (liked ? 1 : 1.6);
    const score = roundHalf(clamp(base + (liked ? 0.4 : -0.6) + noise, 0.5, 5));
    const scored = rng() < 0.92; // algunos vistos quedan sin puntaje
    const likedMark = scored && rng() < (score >= 4.5 ? 0.85 : score >= 4 ? 0.45 : 0.04);
    chosen.set(String(title._id), {
      title,
      score: scored ? score : undefined,
      watched: true,
      liked: likedMark,
      watchlist: false,
      hasSpoilers: false,
      at: randomDate(),
    });
  }

  // Reseñas: de 15 a 20 por usuario (o todas las que pueda, si calificó menos), sobre títulos que calificó. Las
  // armadas a mano de REVIEWS cuentan dentro de ese total; el resto se arma con composeReview según el puntaje, el
  // género y el gusto del usuario. Cerca del 10 % lleva spoilers marcados.
  const usedTexts = new Set<string>(
    [...chosen.values()].flatMap((r) => (r.review ? [r.review] : [])),
  );
  const reviewGoal = REVIEWS_MIN + Math.floor(rng() * (REVIEWS_MAX - REVIEWS_MIN + 1));
  const alreadyReviewed = [...chosen.values()].filter((r) => r.review).length;
  const candidates = shuffle(
    [...chosen.values()].filter((r) => r.watched && r.score !== undefined && !r.review),
    rng,
  );
  for (const rating of candidates.slice(0, Math.max(0, reviewGoal - alreadyReviewed))) {
    const tasteKey = user.profiles.find((key) =>
      pools[key].some((t) => t._id.equals(rating.title._id)),
    );
    const spoilers = rng() < SPOILER_SHARE;
    // Un mismo usuario no repite texto: si sale igual a otra reseña suya, se vuelve a armar (hasta 6 intentos).
    let text = "";
    for (let attempt = 0; attempt < 6; attempt++) {
      text = composeReview({
        title: rating.title,
        score: rating.score!,
        tasteLabel: tasteKey ? PROFILES[tasteKey].label : undefined,
        spoilers,
        rng,
      });
      if (!usedTexts.has(text)) break;
    }
    usedTexts.add(text);
    rating.review = text;
    rating.hasSpoilers = spoilers;
  }

  // "Quiero ver": títulos que todavía no vio, sobre todo de sus perfiles.
  const unwatched = titles.filter((t) => !chosen.has(String(t._id)));
  const watchlistCount = Math.min(unwatched.length, Math.min(40, Math.round(5 + target * 0.08)));
  const wlAffinity = shuffle(unwatched.filter(isAffinity), rng);
  const wlOther = shuffle(
    unwatched.filter((t) => !isAffinity(t)),
    rng,
  );
  const wlFromAffinity = Math.min(wlAffinity.length, Math.round(watchlistCount * 0.8));
  const wlPicked = [
    ...wlAffinity.slice(0, wlFromAffinity),
    ...wlOther.slice(0, watchlistCount - wlFromAffinity),
  ];
  for (const title of wlPicked) {
    chosen.set(String(title._id), {
      title,
      watched: false,
      liked: false,
      watchlist: true,
      hasSpoilers: false,
      at: randomDate(),
    });
  }

  const ratings = [...chosen.values()];
  return {
    user,
    joinedAt,
    ratings,
    watchedCount: ratings.filter((r) => r.watched).length,
    cappedFrom: target < user.watched ? user.watched : undefined,
  };
}

// Listas a sumar: hasta completar PUBLIC_LISTS_TOTAL públicas en toda la base. Los títulos salen del perfil de la
// lista (los mejor puntuados, con algo de azar), de 6 a 15 por lista.
interface PlannedList {
  def: DemoList;
  owner: DemoUser;
  items: TitleRow[];
}

function planLists(pools: Pools, existingPublic: number, existingKeys: Set<string>): PlannedList[] {
  const need = Math.max(0, PUBLIC_LISTS_TOTAL - existingPublic);
  const planned: PlannedList[] = [];
  const owned = new Map<string, number>();
  for (const def of LISTS) {
    if (planned.length >= need) break;
    // Dueño: un usuario demo con ese gusto y con experiencia (50 vistos o más), el que menos listas lleve hasta ahora.
    // Solo los usuarios base: así los dueños de las listas no cambian con DF80 y no se duplican listas ya creadas.
    const candidates = BASE_USERS.filter((u) => u.profiles.includes(def.profile));
    const experienced = candidates.filter((u) => u.watched >= 50);
    const owner = [
      ...(experienced.length ? experienced : candidates.length ? candidates : BASE_USERS),
    ].sort(
      (a, b) =>
        (owned.get(a.username) ?? 0) - (owned.get(b.username) ?? 0) || b.watched - a.watched,
    )[0];
    owned.set(owner.username, (owned.get(owner.username) ?? 0) + 1);
    if (existingKeys.has(`${owner.username}|${def.name}`)) continue;
    const rng = makeRng(`lista:${def.name}`);
    const size = 8 + Math.floor(rng() * 8); // 8 a 15
    const best = [...pools[def.profile]].sort((a, b) => (b.tmdbRating ?? 0) - (a.tmdbRating ?? 0));
    const top = best.slice(0, Math.max(size + 6, Math.ceil(best.length * 0.6)));
    const items = shuffle(top, rng)
      .slice(0, size)
      .sort((a, b) => (b.tmdbRating ?? 0) - (a.tmdbRating ?? 0));
    if (items.length < 6) {
      console.log(`[lista] "${def.name}": solo hay ${items.length} títulos del perfil, no se crea`);
      continue;
    }
    planned.push({ def, owner, items });
  }
  return planned;
}

// ---------- Base de datos ----------

const usersCollection = () => mongoose.connection.collection("user");
const demoEmailFilter = {
  email: { $regex: `@${DEMO_DOMAIN.replace(/\./g, "\\.")}$`, $options: "i" },
};

function protectedEmails(): Set<string> {
  return new Set(
    ["SEED_ADMIN_EMAIL", "SEED_USER_EMAIL", "SEED_SUPERADMIN_EMAIL"]
      .map((name) => process.env[name]?.trim().toLowerCase())
      .filter((email): email is string => Boolean(email)),
  );
}

// Borra SOLO lo de los usuarios con email @demo.cinebox.local (nunca los de prueba ni los reales).
async function resetDemoData(): Promise<string[]> {
  const protectedSet = protectedEmails();
  const docs = (await usersCollection().find(demoEmailFilter).toArray()).filter(
    (doc) => !protectedSet.has(String(doc.email).toLowerCase()),
  );
  const objectIds = docs.map((doc) => doc._id as Types.ObjectId);
  const ids = objectIds.map(String);
  if (!ids.length) {
    console.log("[reset] no hay usuarios demo para borrar");
    return [];
  }
  const counts = {
    calificaciones: await Rating.countDocuments({ userId: { $in: ids } }),
    listas: await List.countDocuments({ ownerId: { $in: ids } }),
  };
  console.log(
    `[reset] ${DRY_RUN ? "borraría" : "borra"}: ${ids.length} usuarios demo, ${counts.calificaciones} calificaciones y ${counts.listas} listas`,
  );
  if (!DRY_RUN) {
    await Rating.deleteMany({ userId: { $in: ids } });
    await List.deleteMany({ ownerId: { $in: ids } });
    await mongoose.connection.collection("account").deleteMany({ userId: { $in: objectIds } });
    await mongoose.connection.collection("session").deleteMany({ userId: { $in: objectIds } });
    await usersCollection().deleteMany({ _id: { $in: objectIds } });
  }
  return ids;
}

// Crea el usuario con signUpEmail (hashea la contraseña) si no existe. Devuelve su id y si se creó.
async function ensureUser(
  user: DemoUser,
  joinedAt: Date,
  password: string,
): Promise<{ id: string; created: boolean }> {
  const email = emailOf(user.username);
  const existing = await usersCollection().findOne({ email });
  // Con --reset --dry-run el usuario "se borraría y se crearía": se lo trata como nuevo.
  if (existing && !(RESET && DRY_RUN)) return { id: String(existing._id), created: false };
  if (DRY_RUN) return { id: String(new Types.ObjectId()), created: true };

  const name = `${user.firstName} ${user.lastName}`;
  const { user: created } = await auth.api.signUpEmail({
    body: {
      name,
      email,
      password,
      username: user.username,
      firstName: user.firstName,
      lastName: user.lastName,
    },
  });
  // Marca de demo, fecha de alta repartida en el tiempo y sin sesiones abiertas por el alta.
  const _id = new Types.ObjectId(created.id);
  await usersCollection().updateOne(
    { _id },
    { $set: { demo: true, createdAt: joinedAt, updatedAt: joinedAt } },
  );
  await mongoose.connection.collection("session").deleteMany({ userId: _id });
  return { id: created.id, created: true };
}

async function writeRatings(userId: string, plan: UserPlan): Promise<void> {
  const docs = plan.ratings.map((r) => ({
    userId,
    titleId: r.title._id,
    season: null,
    ...(r.score !== undefined ? { score: r.score } : {}),
    watched: r.watched,
    liked: r.liked,
    watchlist: r.watchlist,
    ...(r.review ? { review: r.review } : {}),
    hasSpoilers: r.hasSpoilers,
    watchedAt: r.watched ? r.at : null,
    active: true,
    deletedAt: null,
    createdAt: r.at,
    updatedAt: r.at,
  }));
  // En lotes: un usuario de ~1.900 vistos son ~2.000 documentos, y contra Atlas conviene no mandarlos de una sola vez.
  for (let from = 0; from < docs.length; from += INSERT_BATCH) {
    await Rating.collection.insertMany(docs.slice(from, from + INSERT_BATCH), { ordered: false });
  }
}

async function writeList(ownerId: string, planned: PlannedList): Promise<void> {
  const now = daysAgo(3 + Math.floor(makeRng(planned.def.name)() * 60));
  await List.collection.insertOne({
    ownerId,
    name: planned.def.name,
    description: planned.def.description,
    isPublic: true,
    items: planned.items.map((title) => ({ titleId: title._id, addedAt: now })),
    active: true,
    deletedAt: null,
    createdAt: now,
    updatedAt: now,
  });
}

// ---------- Programa ----------

async function run(): Promise<void> {
  const password = process.env.SEED_DEMO_PASSWORD;
  if (!password) {
    throw new Error(
      "Falta SEED_DEMO_PASSWORD (la contraseña común de los usuarios demo). Definila en tu .env o en la terminal; no se escribe en ningún archivo.",
    );
  }
  if (password.length < 8)
    throw new Error("SEED_DEMO_PASSWORD tiene que tener al menos 8 caracteres.");

  await connectMongoDB();
  // Solo el nombre de la base (nunca la URI): sirve para confirmar que no se está sembrando la que no era.
  console.log(`[seed:comunidad] base de datos: ${mongoose.connection.name}`);
  console.log(
    `[seed:comunidad] modo: ${DRY_RUN ? "--dry-run (no escribe nada)" : "escribe en esa base"}${RESET ? " + --reset" : ""}`,
  );
  if (!DRY_RUN) {
    console.log(
      `[seed:comunidad] si esa no es la base que esperabas, cortá ahora con Ctrl+C (${WAIT_SECONDS} s)...`,
    );
    await sleep(WAIT_SECONDS * 1000);
  }

  const resetIds = RESET ? await resetDemoData() : [];

  const titles = (await Title.find({ active: true })
    .select(
      "tmdbId type title genres releaseDate directors keywords originCountries originalLanguage tmdbRating",
    )
    .lean()) as unknown as TitleRow[];
  console.log(`[seed:comunidad] títulos activos en la base: ${titles.length}`);
  if (titles.length < 30) {
    throw new Error(
      "Hay menos de 30 títulos activos: importá o migrá el catálogo antes de sembrar la comunidad.",
    );
  }
  const pools = buildPools(titles);
  console.log(
    `[seed:comunidad] títulos por perfil: ${(Object.keys(PROFILES) as ProfileKey[])
      .map((key) => `${PROFILES[key].label} ${pools[key].length}`)
      .join(" · ")}`,
  );

  // Usuarios y calificaciones.
  const userIds = new Map<string, string>();
  const stats = { users: 0, ratings: 0, reviews: 0, spoilers: 0, lists: 0 };
  const plannedWatched = new Map<string, number>();
  for (const user of USERS) {
    const plan = planUser(user, titles, pools);
    const { id, created } = await ensureUser(user, plan.joinedAt, password);
    userIds.set(user.username, id);
    if (created) stats.users++;
    plannedWatched.set(user.username, plan.watchedCount);
    const skipExisting = !created && (await Rating.exists({ userId: id }));
    if (plan.cappedFrom && !skipExisting) {
      const wanted = levelFor(plan.cappedFrom).name;
      const reached = levelFor(plan.watchedCount).name;
      console.log(
        `[aviso] ${user.username}: con ${titles.length} títulos activos queda en ${plan.watchedCount} vistos (el objetivo era ${plan.cappedFrom})${wanted === reached ? "" : `; nivel ${reached} en vez de ${wanted}`}`,
      );
    }

    if (skipExisting) {
      // Ya sembrado antes: el resumen usa lo que de verdad tiene en la base, no lo planeado.
      plannedWatched.set(user.username, (await getProfileCounts(id)).watched);
      console.log(`[usuario] ${user.username}: ya existe y ya tiene calificaciones, no se toca`);
      continue;
    }
    const reviews = plan.ratings.filter((r) => r.review).length;
    console.log(
      `[usuario] ${user.username}: ${created ? (DRY_RUN ? "crearía" : "creado") : "ya existía"} · ${plan.watchedCount} vistos, ${plan.ratings.filter((r) => r.liked).length} me gusta, ${plan.ratings.filter((r) => r.watchlist).length} para ver, ${reviews} reseñas`,
    );
    if (!DRY_RUN) await writeRatings(id, plan);
    stats.ratings += plan.ratings.length;
    stats.reviews += reviews;
    stats.spoilers += plan.ratings.filter((r) => r.review && r.hasSpoilers).length;
  }

  // Listas: se completan hasta 10 públicas en total (sin contar las de los usuarios demo que se acaban de borrar).
  const demoIds = [...userIds.values()];
  const existingPublic = await List.countDocuments({
    isPublic: true,
    active: true,
    ...(RESET ? { ownerId: { $nin: [...demoIds, ...resetIds] } } : {}),
  });
  const existingLists = RESET
    ? []
    : await List.find({ ownerId: { $in: demoIds } })
        .select("ownerId name")
        .lean();
  const idToUsername = new Map([...userIds.entries()].map(([username, id]) => [id, username]));
  const existingKeys = new Set(
    existingLists.map((list) => `${idToUsername.get(String(list.ownerId))}|${list.name}`),
  );
  console.log(
    `[seed:comunidad] listas públicas en la base (sin las demo a recrear): ${existingPublic}`,
  );
  for (const planned of planLists(pools, existingPublic, existingKeys)) {
    console.log(
      `[lista] ${DRY_RUN ? "crearía" : "creada"} "${planned.def.name}" (${planned.owner.username}, pública, ${planned.items.length} títulos)`,
    );
    if (!DRY_RUN) await writeList(userIds.get(planned.owner.username)!, planned);
    stats.lists++;
  }

  // Resumen: lo que se escribió y cuántos usuarios demo hay por nivel (con los contadores reales de la base).
  console.log(
    `\n[seed:comunidad] resumen ${DRY_RUN ? "(lo que crearía)" : ""}: ${stats.users} usuarios, ${stats.ratings} calificaciones (con "Quiero ver" y "Me gusta"), ${stats.reviews} reseñas (${stats.spoilers} con spoilers) y ${stats.lists} listas`,
  );
  const perLevel = new Map<string, string[]>(LEVELS.map((level) => [level.name, []]));
  for (const user of USERS) {
    const watched = DRY_RUN
      ? (plannedWatched.get(user.username) ?? 0)
      : (await getProfileCounts(userIds.get(user.username)!)).watched;
    perLevel.get(levelFor(watched).name)!.push(`${user.username} (${watched})`);
  }
  console.log("[seed:comunidad] usuarios demo por nivel:");
  const emptyLevels: string[] = [];
  for (const level of LEVELS) {
    const list = perLevel.get(level.name)!;
    if (!list.length) emptyLevels.push(level.name);
    console.log(
      `  ${level.name.padEnd(24)} (desde ${String(level.from).padStart(4)}): ${list.length}${list.length ? "  " + list.join(", ") : ""}`,
    );
  }
  console.log(
    emptyLevels.length
      ? `[aviso] sin ningún usuario demo en: ${emptyLevels.join(", ")} (con pocos títulos activos no se alcanzan los niveles altos; en una base como la de producción sí)`
      : "[seed:comunidad] los 10 niveles tienen al menos un usuario demo",
  );
  const publicNow = DRY_RUN
    ? existingPublic + stats.lists
    : await List.countDocuments({ isPublic: true, active: true });
  console.log(
    `[seed:comunidad] listas públicas en total ${DRY_RUN ? "después" : "ahora"}: ${publicNow}`,
  );
}

run()
  .then(async () => {
    await disconnectMongoDB();
    process.exit(0); // process.exit porque el cliente de Better Auth deja conexiones abiertas
  })
  .catch(async (error: unknown) => {
    console.error("[seed:comunidad] falló:", error instanceof Error ? error.message : error);
    await disconnectMongoDB().catch(() => undefined);
    process.exit(1);
  });
