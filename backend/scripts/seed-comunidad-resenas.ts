// Armado de reseñas para los usuarios demo (DF77, lo usa seed-comunidad.ts). No hay una plantilla con el nombre
// cambiado: cada reseña combina de 1 a 4 frases elegidas al azar (con el generador determinístico del script) según
// el tono del puntaje (amor, bien, mixto, mal), el género del título, algún dato real (año, director) y el gusto del
// usuario. Español rioplatense. Los spoilers son frases genéricas (nunca inventan hechos del título).
export type Rng = () => number;

export interface ReviewTitle {
  type: "movie" | "series";
  title: string;
  genres: string[];
  releaseDate?: Date;
  directors?: string[];
}

export interface ReviewInput {
  title: ReviewTitle;
  score: number; // 0,5 a 5
  tasteLabel?: string; // perfil del usuario al que pertenece el título (ej.: "terror"), si lo hay
  spoilers: boolean;
  rng: Rng;
}

type Tone = "amor" | "bien" | "mixto" | "mal";
const toneOf = (score: number): Tone =>
  score >= 4.5 ? "amor" : score >= 3.5 ? "bien" : score >= 2.5 ? "mixto" : "mal";

const pick = <T>(items: T[], rng: Rng): T => items[Math.floor(rng() * items.length)];

// "La peli" / "la serie".
const objOf = (title: ReviewTitle, capital: boolean): string => {
  const word = title.type === "series" ? "serie" : "peli";
  return capital ? `La ${word}` : `la ${word}`;
};

const OPENERS: Record<Tone, string[]> = {
  amor: [
    "{Obj} me encantó de principio a fin.",
    "Una joya, no tengo otra palabra.",
    "De lo mejor que vi este año.",
    "Me voló la cabeza.",
    "Qué manera de disfrutar de {obj}.",
    "Obra maestra, así de simple.",
    "Me tuvo pegado a la pantalla de punta a punta.",
  ],
  bien: [
    "{Obj} está muy bien.",
    "Me gustó bastante.",
    "Cumple de sobra y se disfruta.",
    "Muy recomendable, aunque no es perfecta.",
    "Entretenida y bien hecha.",
    "Sin ser lo mejor que vi, me dejó contento.",
  ],
  mixto: [
    "Tiene cosas buenas y otras que no tanto.",
    "No está mal, pero esperaba más.",
    "Me quedé a mitad de camino.",
    "{Obj} empieza bien y después se desinfla.",
    "Ni fu ni fa: la vi y ya.",
  ],
  mal: [
    "No me convenció para nada.",
    "Una decepción.",
    "Se me hizo eterna.",
    "Me aburrí bastante, la verdad.",
    "Quería que me gustara y no pasó.",
  ],
};

// Frases por género (primer género del título que tenga frases). `pos` para amor y bien; `neg` para mixto y mal.
const BY_GENRE: Record<string, { pos: string[]; neg: string[] }> = {
  accion: {
    pos: [
      "Las escenas de acción están muy bien filmadas y no te dan respiro.",
      "Tiene ritmo de sobra y las peleas se entienden, que ya es mucho.",
    ],
    neg: [
      "Mucha explosión y poca historia.",
      "La acción se vuelve repetitiva a los veinte minutos.",
    ],
  },
  aventura: {
    pos: [
      "Te mete en el viaje desde el primer minuto.",
      "Tiene ese espíritu de aventura que ya casi no se ve.",
    ],
    neg: [
      "Se estira más de lo que la historia necesita.",
      "La aventura se siente armada con piezas de otras.",
    ],
  },
  animacion: {
    pos: [
      "La animación es una belleza y tiene corazón.",
      "Hace reír a los chicos y emociona a los grandes.",
    ],
    neg: [
      "Linda de ver, pero la historia es demasiado simple.",
      "Visualmente luce, pero emocionalmente no llega.",
    ],
  },
  ciencia_ficcion: {
    pos: [
      "Plantea ideas que te quedan dando vueltas después de los créditos.",
      "El mundo que arma está muy bien pensado.",
    ],
    neg: [
      "Las ideas son buenas, pero se pierde explicando todo.",
      "Promete mucho más de lo que termina contando.",
    ],
  },
  comedia: {
    pos: [
      "Me reí en voz alta más de una vez.",
      "Los chistes funcionan y el elenco se nota afiatado.",
    ],
    neg: ["Los chistes no me hicieron ni cosquillas.", "Buscaba reírme y casi no pasó."],
  },
  crimen: {
    pos: [
      "La trama policial está bien armada y no regala nada.",
      "Te tiene adivinando hasta el final.",
    ],
    neg: [
      "La investigación se vuelve previsible enseguida.",
      "Los giros se ven venir a kilómetros.",
    ],
  },
  drama: {
    pos: [
      "Los silencios dicen más que los diálogos y las actuaciones son enormes.",
      "Te pega en lo emocional sin golpes bajos.",
    ],
    neg: ["Es lenta y no logra emocionar.", "Quiere ser profunda y queda solo solemne."],
  },
  familia: {
    pos: ["Ideal para ver en familia sin que nadie se aburra."],
    neg: ["Muy pensada para los chicos; a los grandes se nos hace larga."],
  },
  fantasia: {
    pos: ["El mundo que construye es riquísimo y se nota el cariño en cada detalle."],
    neg: ["Tenía un montón de potencial y se queda corta."],
  },
  terror: {
    pos: [
      "Genera tensión de verdad, sin depender de sustos baratos.",
      "No la veas de noche si estás solo.",
    ],
    neg: [
      "Los sustos son predecibles y no da miedo.",
      "Terror de manual, sin una sola idea nueva.",
    ],
  },
  misterio: {
    pos: ["Las pistas están bien dosificadas y te hace jugar a ser detective."],
    neg: ["El misterio se resuelve de una manera bastante floja."],
  },
  romance: {
    pos: ["La química entre los protagonistas es lo mejor."],
    neg: ["La historia de amor no me terminó de convencer."],
  },
  suspenso: {
    pos: ["La tensión no afloja ni un minuto.", "Va soltando información justo cuando hace falta."],
    neg: ["Promete mucha tensión y entrega poca.", "El suspenso se apaga antes de la mitad."],
  },
  historia: {
    pos: ["Está muy bien ambientada y te dan ganas de investigar el tema después."],
    neg: ["Se siente más una clase de historia que una película."],
  },
  belico: {
    pos: ["Muestra la guerra sin glorificarla, y eso se agradece."],
    neg: ["Las escenas de batalla no alcanzan para sostener una historia floja."],
  },
  documental: {
    pos: ["Te abre los ojos con datos y testimonios muy bien elegidos."],
    neg: ["Le falta profundidad para el tema que toca."],
  },
  musica: {
    pos: ["La música es un personaje más."],
    neg: ["Las canciones no alcanzan para sostenerla."],
  },
  reality: {
    pos: ["Es adictiva, aunque no quieras admitirlo."],
    neg: ["Más de lo mismo, sin sorpresas."],
  },
};
const GENERIC = {
  pos: ["Está muy bien contada y se pasa volando.", "Tiene buenos personajes y un ritmo parejo."],
  neg: ["No terminó de engancharme.", "El ritmo se cae a mitad de camino."],
};

// "de acción", "de ciencia ficción"... para frases del tipo "Una peli de acción que...".
const GENRE_PHRASE: Record<string, string> = {
  accion: "de acción",
  aventura: "de aventuras",
  animacion: "de animación",
  ciencia_ficcion: "de ciencia ficción",
  comedia: "de comedia",
  crimen: "de crimen",
  drama: "dramática",
  familia: "para toda la familia",
  fantasia: "de fantasía",
  historia: "histórica",
  terror: "de terror",
  misterio: "de misterio",
  romance: "romántica",
  suspenso: "de suspenso",
  belico: "bélica",
  musica: "musical",
};

function genreSentence(title: ReviewTitle, tone: Tone, rng: Rng): string {
  const group = tone === "amor" || tone === "bien" ? "pos" : "neg";
  const known = title.genres.find((genre) => BY_GENRE[genre]);
  return pick((known ? BY_GENRE[known] : GENERIC)[group], rng);
}

// Frase con un dato real del título (año, director o género). Puede no haber ninguno.
function factSentence(title: ReviewTitle, tone: Tone, rng: Rng): string | null {
  const options: string[] = [];
  const year = title.releaseDate?.getFullYear();
  const director = title.directors?.[0];
  const positive = tone === "amor" || tone === "bien";
  if (year) {
    const age = new Date().getFullYear() - year;
    if (positive && age >= 15)
      options.push(
        `Para ser de ${year}, envejeció muy bien.`,
        `Un clásico de ${year} que sigue en pie.`,
      );
    else if (positive)
      options.push(
        `Estrenada en ${year}, se siente fresca.`,
        `Lo mejor de ${year} que vi hasta ahora.`,
      );
    else if (age >= 15) options.push(`Siendo de ${year}, esperaba que hubiera envejecido mejor.`);
    else
      options.push(
        `Estrenada en ${year}, y se me olvidó rápido.`,
        `Es de ${year} y no deja marca.`,
      );
  }
  if (director) {
    if (positive)
      options.push(`Se nota la mano de ${director}.`, `${director} dirige con un pulso impecable.`);
    else if (tone === "mixto") options.push(`${director} tiene mejores trabajos.`);
    else options.push(`Esperaba bastante más de ${director}.`);
  }
  const genre = title.genres.find((g) => GENRE_PHRASE[g]);
  if (genre) {
    const kind = title.type === "series" ? "serie" : "peli";
    if (positive) options.push(`Una ${kind} ${GENRE_PHRASE[genre]} que vale la pena.`);
    else options.push(`Una ${kind} ${GENRE_PHRASE[genre]} que no me atrapó.`);
  }
  return options.length ? pick(options, rng) : null;
}

function tasteSentence(tasteLabel: string | undefined, tone: Tone, rng: Rng): string | null {
  const positive = tone === "amor" || tone === "bien";
  if (tasteLabel) {
    return positive
      ? pick(
          [
            `Va directo a lo que más me gusta: ${tasteLabel}.`,
            `Soy fan de ${tasteLabel} y esta no me falló.`,
          ],
          rng,
        )
      : pick(
          [
            `Siendo fan de ${tasteLabel}, me dolió más.`,
            `Para alguien que es fan de ${tasteLabel}, esperaba otra cosa.`,
          ],
          rng,
        );
  }
  return positive
    ? pick(
        [
          "No es lo que suelo ver y me sorprendió para bien.",
          "Fuera de mis gustos de siempre, y aun así me ganó.",
        ],
        rng,
      )
    : pick(["No es lo mío, igual lo reconozco.", "Capaz no es para mí, pero no me atrapó."], rng);
}

function closer(title: ReviewTitle, tone: Tone, rng: Rng): string {
  const series = title.type === "series";
  if (tone === "amor") {
    return pick(
      series
        ? [
            "Para maratonear sin culpa.",
            "La recomiendo sin dudar.",
            "Anotala en la lista, no te arrepentís.",
          ]
        : [
            "La recomiendo sin dudar.",
            "Volvería a verla mañana mismo.",
            "Anotala en la lista, no te arrepentís.",
          ],
      rng,
    );
  }
  if (tone === "bien") {
    return pick(
      [
        "Para un finde de sillón viene perfecta.",
        "Vale la pena darle una oportunidad.",
        "Buena opción para esta noche.",
      ],
      rng,
    );
  }
  if (tone === "mixto") {
    return pick(
      ["Está bien para una tarde sin muchas expectativas.", "Se deja ver, pero no más que eso."],
      rng,
    );
  }
  return pick(["No se la recomiendo a nadie.", "Hay mejores cosas para ver.", "Yo paso."], rng);
}

function spoilerSentence(tone: Tone, rng: Rng): string {
  if (tone === "amor" || tone === "bien") {
    return pick(
      [
        "Spoiler: el final me dejó con la boca abierta.",
        "Spoiler: el giro del último tramo es lo mejor de todo.",
        "Spoiler: no me esperaba lo que le pasa al protagonista.",
      ],
      rng,
    );
  }
  if (tone === "mixto") {
    return pick(
      ["Spoiler: el final me pareció apurado.", "Spoiler: el giro se ve venir desde la mitad."],
      rng,
    );
  }
  return pick(
    [
      "Spoiler: el final no cierra nada y me dejó con bronca.",
      "Spoiler: el giro es lo más flojo de todo.",
    ],
    rng,
  );
}

// Devuelve el texto de la reseña (1 a 4 frases; con spoilers, la frase de spoiler es una de ellas).
export function composeReview({ title, score, tasteLabel, spoilers, rng }: ReviewInput): string {
  const tone = toneOf(score);
  const fill = (text: string) =>
    text.replace(/\{Obj\}/g, objOf(title, true)).replace(/\{obj\}/g, objOf(title, false));

  const sentences = 1 + Math.floor(rng() * 4); // 1 a 4
  const opener = fill(pick(OPENERS[tone], rng));
  if (sentences === 1) {
    if (spoilers) return spoilerSentence(tone, rng);
    // Una sola frase: a veces el comentario del género o del dato, no siempre la apertura (menos repetidas).
    const single = [
      opener,
      genreSentence(title, tone, rng),
      factSentence(title, tone, rng) ?? opener,
    ];
    return pick(single, rng);
  }

  // Frases opcionales, en orden aleatorio; el cierre, si toca, va al final.
  const optional: string[] = [genreSentence(title, tone, rng)];
  const fact = factSentence(title, tone, rng);
  if (fact) optional.push(fact);
  const taste = tasteSentence(tasteLabel, tone, rng);
  if (taste) optional.push(taste);
  const shuffled = optional
    .map((text) => ({ text, k: rng() }))
    .sort((a, b) => a.k - b.k)
    .map((item) => item.text);

  const body = [opener];
  const slots = sentences - 1 - (spoilers ? 1 : 0);
  const useCloser = slots >= 1 && rng() < 0.5;
  const middleSlots = slots - (useCloser ? 1 : 0);
  body.push(...shuffled.slice(0, Math.max(0, middleSlots)));
  if (spoilers) body.push(spoilerSentence(tone, rng));
  if (useCloser) body.push(closer(title, tone, rng));
  return body.join(" ");
}
