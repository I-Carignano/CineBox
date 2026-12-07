// Modo deslizar (F10, DF51, DF70): arma el próximo lote de tarjetas. No sabe de HTTP ni consulta Mongo: junta lo que
// ya saben hacer los services. Desde DF70 es personal y mezcla épocas (antes eran los estrenos de 90 días, 1 año, 3
// años y todo, por popularidad):
//   1. Con historial: los títulos que más se parecen a lo que el usuario vio, calificó, marcó con Me gusta, quiere ver
//      o juntó en listas (restando lo parecido a lo que calificó con 2 o menos), según el perfil de gustos.
//   2. Si no alcanzan (o no hay historial): los mejor puntuados de cualquier época, estrenados y con votos suficientes.
//   3. Del conjunto se elige con azar ponderado y diversidad: como mucho ~30 % de una misma década y, sin filtro de
//      tipo, ni todo películas ni todo series. Dos pedidos seguidos no dan el mismo mazo.
// Nunca ofrece lo que el usuario ya tocó (cualquier marca, reseña o lista) ni los `exclude` (lo que ya pasó sin marcar,
// DF53). No importa estrenos de TMDB: el carrusel del inicio ya lo hace. No guarda nada: cada marca es una calificación
// (PUT /api/calificaciones/titulo/:titleId).
import type { TitleType } from "../schemas/title.schema.js";
import { HomeCard, toCard } from "./home.service.js";
import {
  Candidate,
  fromScored,
  PERSONAL_POOL,
  pickDiverse,
  QUALITY_POOL,
  qualityCandidate,
  Random,
  rankPersonal,
} from "./personalized.service.js";
import { getTasteProfile, TasteProfile } from "./taste.service.js";
import { findQualityTitles, getKeywordStats } from "./titles.service.js";

// Con menos personales que 2 mazos, se completa con los mejor puntuados: solo lo que falta para tener de dónde elegir
// (con muchos de relleno, ahogarían a los personales); sin ninguno (sin historial), la tanda entera de calidad.
const PERSONAL_MARGIN = 2;

export interface SwipeDeck {
  data: HomeCard[];
  // personalized: el mazo se armó con su historial. rangeDays quedó de DF51 y es siempre null (ya no hay rangos de
  // fechas); se mantiene para no romper a quien lo tipa.
  meta: { rangeDays: null; personalized: boolean };
}

export interface DeckOptions {
  profile?: TasteProfile; // el de getTasteProfile; las pruebas pasan uno armado a mano
  random?: Random;
}

// El mazo ya puntuado y elegido, sin armar las tarjetas (lo usan getDeck y las pruebas).
export async function pickDeck(
  profile: TasteProfile,
  type: TitleType | "all",
  limit: number,
  skippedIds: string[] = [],
  random?: Random,
): Promise<{ picked: Candidate[]; personalized: boolean }> {
  const typeFilter = type === "all" ? undefined : type;
  const excludeIds = [...new Set([...profile.marked, ...profile.seen, ...skippedIds])];
  const stats = profile.positives.length > 0 ? await getKeywordStats() : undefined;

  const personal = await rankPersonal(
    profile,
    { type: typeFilter, excludeIds, forDeck: true, limit: PERSONAL_POOL },
    stats,
  );
  const candidates = personal.map(fromScored);

  if (personal.length < limit * PERSONAL_MARGIN) {
    const taken = new Set([...excludeIds, ...personal.map(({ title }) => String(title._id))]);
    const missing = Math.max(limit, limit * PERSONAL_MARGIN - personal.length);
    const quality = await findQualityTitles({
      type: typeFilter,
      excludeIds: [...taken],
      limit: personal.length === 0 ? QUALITY_POOL : Math.min(QUALITY_POOL, missing),
    });
    candidates.push(...quality.map(qualityCandidate));
  }

  return {
    picked: pickDiverse(candidates, limit, { random, mixTypes: type === "all" }),
    personalized: personal.length > 0,
  };
}

export async function getDeck(
  userId: string,
  type: TitleType | "all",
  limit: number,
  skippedIds: string[] = [],
  { profile, random }: DeckOptions = {},
): Promise<SwipeDeck> {
  const { picked, personalized } = await pickDeck(
    profile ?? (await getTasteProfile(userId)),
    type,
    limit,
    skippedIds,
    random,
  );
  return {
    data: picked.map(({ title }) => toCard(title)),
    meta: { rangeDays: null, personalized },
  };
}
