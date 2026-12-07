// Datos de demostración (npm run seed:demo, DF66): suma listas públicas temáticas y reseñas a la base de MONGODB_URI
// para que la app no se vea vacía en la defensa. NO crea usuarios ni toca sus contraseñas: usa los 3 usuarios de
// prueba que ya existen (se buscan por email: SEED_ADMIN_EMAIL, SEED_USER_EMAIL y SEED_SUPERADMIN_EMAIL del .env).
// - 6 listas públicas con 6 a 10 títulos cada una. Los títulos se buscan por tmdbId (y tipo) y, si no está, por
//   título exacto; los que no existen en esa base se saltean. Una lista que queda con menos de 6 no se crea.
// - 15 reseñas con texto y puntaje coherente (el título se busca igual). Calificaciones (La vi) con puntaje y reseña.
// Idempotente: si el dueño ya tiene una lista con ese nombre, o ya existe una calificación suya sobre ese título
// (con o sin reseña), no se toca nada. Se puede correr las veces que haga falta.
// Antes de escribir imprime el nombre de la base y espera 5 segundos (Ctrl+C si no es la que esperabas).
// Con --dry-run solo muestra qué haría, sin escribir ni esperar.
// Producción: MONGODB_URI="<uri de prod>" npm run seed:demo -- --dry-run, y después sin --dry-run
// (la URI solo en la terminal; dotenv no pisa variables que ya están en el entorno).
import "dotenv/config";
import mongoose from "mongoose";
import { connectMongoDB, disconnectMongoDB } from "../src/config/db.js";
import Title from "../src/models/Title.js";
import Rating from "../src/models/Rating.js";
import List from "../src/models/List.js";

const DRY_RUN = process.argv.includes("--dry-run");
const MIN_ITEMS = 6;
const MAX_ITEMS = 10;
const WAIT_SECONDS = 5;

type Who = "admin" | "user" | "superadmin";
type Kind = "movie" | "series";
// [tmdbId, tipo, título (respaldo si no está el tmdbId)]
type Candidate = [number, Kind, string];

interface DemoList {
  owner: Who;
  name: string;
  description: string;
  titles: Candidate[];
}

interface DemoReview {
  who: Who;
  title: Candidate;
  score: number;
  review: string;
}

const LISTS: DemoList[] = [
  {
    owner: "user",
    name: "Ciencia ficción para pensar",
    description: "Historias del futuro que te dejan dándole vueltas a la cabeza un buen rato.",
    titles: [
      [603, "movie", "Matrix"],
      [605, "movie", "Matrix: Revoluciones"],
      [157336, "movie", "Interestelar"],
      [264660, "movie", "Ex-Máquina"],
      [6479, "movie", "Soy Leyenda"],
      [76341, "movie", "Mad Max: Furia en el camino"],
      [348, "movie", "Alien: El Octavo Pasajero"],
      [42009, "series", "Black Mirror"],
      [70160, "movie", "Los juegos del hambre"],
      [624860, "movie", "Matrix resurrecciones"],
    ],
  },
  {
    owner: "admin",
    name: "Clásicos que no pasan de moda",
    description: "Las que hay que ver al menos una vez en la vida, y volver a ver cada tanto.",
    titles: [
      [238, "movie", "El Padrino"],
      [105, "movie", "Volver al Futuro"],
      [597, "movie", "Titanic"],
      [694, "movie", "El resplandor"],
      [680, "movie", "Tiempos Violentos"],
      [807, "movie", "Se7en: Los Siete Pecados Capitales"],
      [862, "movie", "Toy Story"],
      [771, "movie", "Mi pobre angelito"],
      [550, "movie", "El club de la pelea"],
      [348, "movie", "Alien: El Octavo Pasajero"],
    ],
  },
  {
    owner: "superadmin",
    name: "Noche de terror",
    description: "Apagá las luces, taponá las ventanas y no mires atrás.",
    titles: [
      [694, "movie", "El resplandor"],
      [348, "movie", "Alien: El Octavo Pasajero"],
      [1400837, "movie", "Madre siniestra"],
      [1496696, "movie", "El criadero"],
      [1492566, "movie", "Dracula Eternal"],
      [1339713, "movie", "Obsesión"],
      [1413, "series", "American Horror Story"],
      [1622, "series", "Supernatural"],
      [1813355, "series", "Una historia de Derry"],
      [1423191, "movie", "Resident Evil: Noche cero"],
    ],
  },
  {
    owner: "user",
    name: "Series para maratonear",
    description: "Para cuando el fin de semana está libre y el mate no se enfría.",
    titles: [
      [1396, "series", "Breaking Bad"],
      [70523, "series", "Dark"],
      [76331, "series", "Succession"],
      [136315, "series", "El Oso"],
      [42009, "series", "Black Mirror"],
      [124364, "series", "From"],
      [259909, "series", "Dexter: Resurrección"],
      [153312, "series", "Tulsa King"],
      [5920, "series", "El mentalista"],
      [103540, "series", "Percy Jackson y los dioses del Olimpo"],
    ],
  },
  {
    owner: "admin",
    name: "Para reírse un rato",
    description: "Comedias para cortar la semana, solo o con amigos.",
    titles: [
      [2316, "series", "La Oficina"],
      [2710, "series", "Siempre hace sol en Filadelfia"],
      [18347, "series", "Community"],
      [295778, "series", "Scrubs"],
      [1100, "series", "Cómo conocí a tu madre"],
      [1420, "series", "New Girl"],
      [1421, "series", "Una Familia Moderna"],
      [18785, "movie", "¿Qué Pasó Ayer?"],
      [2691, "series", "Dos Hombres y Medio"],
      [771, "movie", "Mi pobre angelito"],
    ],
  },
  {
    owner: "superadmin",
    name: "Para ver en familia",
    description: "Aptas para todos, de los más chicos a los más grandes.",
    titles: [
      [862, "movie", "Toy Story"],
      [10191, "movie", "Cómo Entrenar A Tu Dragón"],
      [129, "movie", "El viaje de Chihiro"],
      [771, "movie", "Mi pobre angelito"],
      [105, "movie", "Volver al Futuro"],
      [791523, "movie", "Wildwood: El bosque salvaje"],
      [1137888, "movie", "Misión bolsa mágica"],
      [103540, "series", "Percy Jackson y los dioses del Olimpo"],
      [1538497, "movie", "Hechizo: Bienvenidos a Hexe"],
      [120, "movie", "El señor de los anillos: La comunidad del anillo"],
    ],
  },
];

const REVIEWS: DemoReview[] = [
  {
    who: "user",
    title: [603, "movie", "Matrix"],
    score: 5,
    review:
      "Una obra maestra. La volví a ver después de años y sigue siendo una locura: la acción, la música y esa idea de que nada es lo que parece. Si todavía no la viste, ¿qué estás esperando?",
  },
  {
    who: "user",
    title: [157336, "movie", "Interestelar"],
    score: 4.5,
    review:
      "Me hizo llorar en pleno espacio, literal. La música te pasa por arriba y la parte del planeta del agua es angustiante. Un poquito larga, pero vale cada minuto.",
  },
  {
    who: "user",
    title: [1396, "series", "Breaking Bad"],
    score: 5,
    review:
      "La mejor serie que vi. Cómo va cambiando Walter White, de profe tímido a un tipo temible, es una clase de guion. No la dejes a la mitad.",
  },
  {
    who: "user",
    title: [862, "movie", "Toy Story"],
    score: 4,
    review:
      "Un clásico que envejeció bárbaro. Ideal para ver en familia y a los grandes nos pega fuerte la nostalgia.",
  },
  {
    who: "user",
    title: [6479, "movie", "Soy Leyenda"],
    score: 3,
    review:
      "Arranca buenísima, con la ciudad vacía y esa soledad, pero el final me dejó con gusto a poco. Está bien para pasar la tarde.",
  },
  {
    who: "admin",
    title: [238, "movie", "El Padrino"],
    score: 5,
    review:
      "Cine con mayúsculas. Cada escena está cuidada al detalle y Brando y Pacino están enormes. Te la recomiendo para un domingo largo.",
  },
  {
    who: "admin",
    title: [105, "movie", "Volver al Futuro"],
    score: 4.5,
    review:
      "Divertidísima de principio a fin. El guion cierra perfecto y Doc Brown es un personaje entrañable. De esas que se pueden ver mil veces.",
  },
  {
    who: "admin",
    title: [2316, "series", "La Oficina"],
    score: 4.5,
    review:
      "Humor incómodo del mejor. Michael Scott te da vergüenza ajena y a la vez no podés dejar de mirarlo. Ideal para maratonear con unos mates.",
  },
  {
    who: "admin",
    title: [807, "movie", "Se7en: Los Siete Pecados Capitales"],
    score: 4,
    review:
      "Tensa, oscura y con un final que te deja helado. No la veas de noche si estás solo, ojo.",
  },
  {
    who: "admin",
    title: [771, "movie", "Mi pobre angelito"],
    score: 3.5,
    review:
      "Una joyita navideña, aunque algunas trampas ya son medio exageradas. Igual me sigue sacando una sonrisa.",
  },
  {
    who: "superadmin",
    title: [694, "movie", "El resplandor"],
    score: 5,
    review:
      "Terror psicológico de verdad: la tensión va creciendo sin un solo susto barato. Jack Nicholson está desatado.",
  },
  {
    who: "superadmin",
    title: [348, "movie", "Alien: El Octavo Pasajero"],
    score: 4.5,
    review:
      "Una nave, un bicho y claustrofobia total. Envejeció muy bien y su ambientación sigue siendo una referencia.",
  },
  {
    who: "superadmin",
    title: [129, "movie", "El viaje de Chihiro"],
    score: 5,
    review:
      "Preciosa. Cada escena es una pintura y la historia tiene un corazón enorme. Para ver en familia sin dudarlo.",
  },
  {
    who: "superadmin",
    title: [70523, "series", "Dark"],
    score: 4.5,
    review:
      "Hay que prestar atención y tener a mano el árbol genealógico, pero la recompensa es enorme. Un rompecabezas de viajes en el tiempo que cierra bien.",
  },
  {
    who: "superadmin",
    title: [1100, "series", "Cómo conocí a tu madre"],
    score: 3.5,
    review:
      "Divertida y con buen elenco, aunque se estira de más en las últimas temporadas. Las primeras son oro.",
  },
];

const EMAIL_ENV: Record<Who, string> = {
  admin: "SEED_ADMIN_EMAIL",
  user: "SEED_USER_EMAIL",
  superadmin: "SEED_SUPERADMIN_EMAIL",
};

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const daysAgo = (days: number): Date => new Date(Date.now() - days * 24 * 60 * 60 * 1000);
const escapeRegex = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Id (texto) de cada usuario de prueba, buscado por email en la colección "user" de Better Auth.
async function findUsers(): Promise<Partial<Record<Who, string>>> {
  const collection = mongoose.connection.collection("user");
  const found: Partial<Record<Who, string>> = {};
  for (const who of Object.keys(EMAIL_ENV) as Who[]) {
    const email = process.env[EMAIL_ENV[who]]?.trim().toLowerCase();
    if (!email) {
      console.warn(`[seed:demo] falta ${EMAIL_ENV[who]} en el entorno: se saltea ${who}`);
      continue;
    }
    const user = await collection.findOne({ email });
    if (!user) {
      console.warn(
        `[seed:demo] no existe el usuario ${who} (${email}): se saltea (el script no crea usuarios)`,
      );
      continue;
    }
    found[who] = String(user._id);
  }
  return found;
}

// Primero por tmdbId y tipo; si no está, por título exacto y tipo. Solo títulos activos.
async function findTitle([tmdbId, type, name]: Candidate) {
  return (
    (await Title.findOne({ tmdbId, type, active: true }).select("_id title")) ??
    (await Title.findOne({
      type,
      active: true,
      title: new RegExp(`^${escapeRegex(name)}$`, "i"),
    }).select("_id title"))
  );
}

async function createLists(users: Partial<Record<Who, string>>): Promise<number> {
  let created = 0;
  for (const list of LISTS) {
    const ownerId = users[list.owner];
    if (!ownerId) {
      console.log(`[lista] "${list.name}": se saltea (falta el usuario ${list.owner})`);
      continue;
    }
    if (await List.exists({ ownerId, name: list.name })) {
      console.log(`[lista] "${list.name}" (${list.owner}): ya existe, no se toca`);
      continue;
    }

    const items: { titleId: mongoose.Types.ObjectId }[] = [];
    const missing: string[] = [];
    for (const candidate of list.titles) {
      const title = await findTitle(candidate);
      if (!title) missing.push(candidate[2]);
      else if (!items.some((item) => item.titleId.equals(title._id)) && items.length < MAX_ITEMS) {
        items.push({ titleId: title._id });
      }
    }
    if (missing.length)
      console.log(`[lista] "${list.name}": no están en esta base: ${missing.join(", ")}`);
    if (items.length < MIN_ITEMS) {
      console.log(
        `[lista] "${list.name}": quedó con ${items.length} títulos (mínimo ${MIN_ITEMS}), no se crea`,
      );
      continue;
    }

    console.log(
      `[lista] ${DRY_RUN ? "crearía" : "creada"} "${list.name}" (${list.owner}, pública, ${items.length} títulos)`,
    );
    if (!DRY_RUN) {
      await List.create({
        ownerId,
        name: list.name,
        description: list.description,
        isPublic: true,
        items: items.map((item) => ({ ...item, addedAt: new Date() })),
      });
    }
    created++;
  }
  return created;
}

async function createReviews(users: Partial<Record<Who, string>>): Promise<number> {
  let created = 0;
  for (const [index, review] of REVIEWS.entries()) {
    const userId = users[review.who];
    const label = `${review.who} → ${review.title[2]}`;
    if (!userId) {
      console.log(`[reseña] ${label}: se saltea (falta el usuario)`);
      continue;
    }
    const title = await findTitle(review.title);
    if (!title) {
      console.log(`[reseña] ${label}: el título no está en esta base, se saltea`);
      continue;
    }
    // Un solo documento por usuario, título y temporada: si ya hay uno (con o sin reseña) no se pisa.
    if (await Rating.exists({ userId, titleId: title._id, season: null })) {
      console.log(`[reseña] ${label}: ya tiene calificación, no se toca`);
      continue;
    }

    console.log(`[reseña] ${DRY_RUN ? "crearía" : "creada"} ${label} (${review.score}★)`);
    if (!DRY_RUN) {
      await Rating.create({
        userId,
        titleId: title._id,
        season: null,
        score: review.score,
        review: review.review,
        watched: true,
        watchedAt: daysAgo(3 + index * 2),
        liked: review.score >= 4.5,
      });
    }
    created++;
  }
  return created;
}

async function run(): Promise<void> {
  await connectMongoDB();
  // Solo el nombre de la base (nunca la URI): sirve para confirmar que no se está sembrando la que no era.
  console.log(`[seed:demo] base de datos: ${mongoose.connection.name}`);
  console.log(
    `[seed:demo] modo: ${DRY_RUN ? "--dry-run (no escribe nada)" : "escribe en esa base"}`,
  );

  if (!DRY_RUN) {
    console.log(
      `[seed:demo] si esa no es la base que esperabas, cortá ahora con Ctrl+C (${WAIT_SECONDS} s)...`,
    );
    await sleep(WAIT_SECONDS * 1000);
  }

  const users = await findUsers();
  if (!Object.keys(users).length) {
    console.log("[seed:demo] no se encontró ningún usuario de prueba: no hay nada para hacer");
    return;
  }
  const lists = await createLists(users);
  const reviews = await createReviews(users);
  console.log(`[seed:demo] ${DRY_RUN ? "crearía" : "creó"}: ${lists} listas y ${reviews} reseñas`);
}

run()
  .catch((error: unknown) => {
    console.error("[seed:demo] falló:", error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(disconnectMongoDB);
