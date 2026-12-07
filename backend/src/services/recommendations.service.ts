// Recomendaciones por contenido (F8, DF43, DF63, DF70): a partir del perfil de gustos del usuario (lo que calificó alto,
// marcó con Me gusta, quiere ver y juntó en listas, restando lo parecido a lo que calificó con 2 o menos), los títulos que
// más se parecen y que todavía no vio. Sin HTTP ni LLM: la usan la sección "Recomendados" del inicio y la herramienta
// `recomendar` del asistente, con el mismo ranking que el Modo deslizar y "¿Qué veo hoy?" (personalized.service.ts).
// Acá no hay azar: el mismo historial da la misma lista (el asistente y el inicio tienen que poder explicarla).
// Sin semillas, o si ningún candidato se parece a nada, devuelve los mejor puntuados que no vio.
import type { TitleGenre, TitleType } from "../schemas/title.schema.js";
import { rankPersonal } from "./personalized.service.js";
import { getTasteProfile } from "./taste.service.js";
import { findTopTitles, TitleLean } from "./titles.service.js";

export interface Recommendations {
  // vacío = todavía no hizo nada que sirva de base (títulos que le gustaron, quiere ver o tiene en listas)
  basedOn: { titles: string[]; genres: TitleGenre[] };
  titles: TitleLean[];
  // Por qué se recomienda cada uno (id → motivos con datos reales). Vacío si no hubo semillas.
  reasons: Map<string, string[]>;
}

export async function recommendFor(
  userId: string,
  type: TitleType | undefined,
  limit: number,
  maxAge?: number,
  alsoExclude: string[] = [], // ya recomendados en la charla (DF68)
  skip?: (title: TitleLean) => boolean, // los que el usuario nombró en la charla (DF68)
): Promise<Recommendations> {
  const profile = await getTasteProfile(userId);
  const excludeIds = [...new Set([...profile.seen, ...alsoExclude])];
  const genres = [...profile.genres.entries()].sort((a, b) => b[1] - a[1]).map(([genre]) => genre);
  const basedOn = {
    titles: profile.positives.slice(0, 5).map(({ title }) => title.title),
    genres: genres.slice(0, 3),
  };

  // Con semillas: los que más se parecen a lo que le gustó (sin lo ya visto).
  const similar = await rankPersonal(profile, { type, maxAge, excludeIds, skip, limit });
  if (similar.length > 0) {
    return {
      basedOn,
      titles: similar.map(({ title }) => title),
      reasons: new Map(similar.map(({ title, reasons }) => [String(title._id), reasons])),
    };
  }

  // Sin semillas (o sin nada parecido): los mejor puntuados que no vio.
  // Con el filtro de recomendables (DF68): estrenados y con votos. Se piden de más porque `skip` puede descartar.
  const top = await findTopTitles({
    excludeIds,
    type,
    maxAge,
    recommendable: true,
    limit: skip ? limit + 10 : limit,
  });
  return {
    basedOn,
    titles: top.filter((title) => !skip?.(title)).slice(0, limit),
    reasons: new Map(),
  };
}
