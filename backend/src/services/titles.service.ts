// Capa de servicio de títulos: la lógica de negocio y el acceso a datos, en UN solo lugar.
// No sabe nada de HTTP (req/res). Los ids llegan ya validados (isValidObjectId) por el controller.
// replace/update/delete reciben el documento ya buscado: así el controller puede responder 400/404 antes.
// Baja lógica (DF27): lo público solo ve activos; el admin puede pedir inactivos o todos (?estado, como películas).
import { QueryFilter } from "mongoose";
import Title, { ITitleDocument } from "../models/Title.js";
import { escapeRegex } from "../lib/escape-regex.js";
import {
  CreateTitleInput,
  ListTitlesInput,
  TitleStatus,
  TitleType,
  UpdateTitleInput,
} from "../schemas/title.schema.js";
import { Paginated } from "../types/pagination.types.js";

// Activo = active distinto de false (incluye documentos sin el campo, igual que en películas).
const ACTIVE_ONLY: QueryFilter<ITitleDocument> = { active: { $ne: false } };

function statusFilter(status: TitleStatus): QueryFilter<ITitleDocument> {
  if (status === "inactivas") return { active: false };
  if (status === "todas") return {};
  return { ...ACTIVE_ONLY };
}

// El filtro se arma campo por campo desde input ya validado por Zod: nunca se pasa el input crudo a Mongo.
// `estado` solo cuenta si quien pide puede ver inactivos (admin); si no, siempre "activas".
function buildFilter(
  { search, type, genre, featured, estado }: ListTitlesInput,
  canSeeInactive: boolean
): QueryFilter<ITitleDocument> {
  const filter = statusFilter(canSeeInactive ? (estado ?? "activas") : "activas");
  if (type) filter.type = type;
  if (genre) filter.genres = genre; // en un array, igualdad = "contiene"
  if (featured !== undefined) filter.featured = featured;
  if (search) {
    // Regex escapada (no $text): encuentra palabras a medias mientras se escribe ("padri" → "El padrino").
    const safe = escapeRegex(search);
    filter.$or = [
      { title: { $regex: safe, $options: "i" } },
      { originalTitle: { $regex: safe, $options: "i" } },
    ];
  }
  return filter;
}

export async function listTitles(input: ListTitlesInput, canSeeInactive = false): Promise<Paginated<ITitleDocument>> {
  const { page, limit, sortBy, sortOrder } = input;
  const filter = buildFilter(input, canSeeInactive);

  const [data, total] = await Promise.all([
    Title.find(filter)
      // _id como desempate: si no, títulos con el mismo valor de orden podrían repetirse entre páginas.
      .sort({ [sortBy]: sortOrder === "asc" ? 1 : -1, _id: 1 })
      .skip((page - 1) * limit)
      .limit(limit),
    Title.countDocuments(filter),
  ]);

  return { data, meta: { total, page, limit, totalPages: Math.ceil(total / limit) } };
}

// Sin includeInactive (público y user), un título dado de baja es como si no existiera (el controller responde 404).
export function findTitleById(id: string, includeInactive = false): Promise<ITitleDocument | null> {
  return Title.findOne(includeInactive ? { _id: id } : { _id: id, ...ACTIVE_ONLY });
}

// ¿Ya hay otro título con ese (type, tmdbId)? Para responder 400 claro antes de chocar con el índice único.
// exceptId: el título que se está editando (no cuenta como duplicado de sí mismo).
export async function tmdbIdTaken(type: TitleType, tmdbId: number, exceptId?: string): Promise<boolean> {
  const filter: QueryFilter<ITitleDocument> = { type, tmdbId };
  if (exceptId) filter._id = { $ne: exceptId };
  return (await Title.exists(filter)) !== null;
}

export function createTitle(input: CreateTitleInput, createdBy: string): Promise<ITitleDocument> {
  return Title.create({ ...input, createdBy });
}

// PUT: reemplazo completo. Lo opcional que no venga se borra o vuelve a su default.
// No toca active / deletedAt (eso es baja y restaurar) ni createdBy (quién lo cargó).
export function replaceTitle(title: ITitleDocument, input: CreateTitleInput): Promise<ITitleDocument> {
  title.set({
    originalTitle: undefined,
    overview: undefined,
    releaseDate: undefined,
    runtimeMinutes: undefined,
    genres: [],
    directors: [],
    cast: [],
    posterUrl: undefined,
    backdropUrl: undefined,
    tmdbId: null,
    tmdbRating: undefined,
    seasons: [],
    providersAR: [],
    source: "manual",
    featured: false,
    ...input,
  });
  return title.save();
}

// PATCH: solo cambia los campos que vienen en el body (ej.: { featured: true } para destacar).
export function updateTitle(title: ITitleDocument, input: UpdateTitleInput): Promise<ITitleDocument> {
  title.set(input);
  return title.save();
}

// Baja lógica: queda en la base, oculto en lo público y restaurable. Si ya estaba inactivo no cambia nada
// (se conserva la fecha de la primera baja): repetir el DELETE da el mismo resultado.
export async function deactivateTitle(title: ITitleDocument): Promise<ITitleDocument> {
  if (!title.active) return title;
  title.set({ active: false, deletedAt: new Date() });
  return title.save();
}

// Restaurar: vuelve a ser público. Sobre uno activo no hace nada.
export async function restoreTitle(title: ITitleDocument): Promise<ITitleDocument> {
  if (title.active) return title;
  title.set({ active: true, deletedAt: null });
  return title.save();
}

// Baja física: eliminación definitiva, no se puede deshacer.
export async function deleteTitle(title: ITitleDocument): Promise<void> {
  await title.deleteOne();
}
