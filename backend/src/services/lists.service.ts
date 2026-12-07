// Capa de servicio de listas: lógica de negocio y acceso a datos. No sabe nada de HTTP.
// Los ids llegan validados por el controller; los permisos (dueño / admin / visibilidad) también los decide él.
// Los títulos dados de baja no se muestran en ninguna lista (ni cuentan ni dan portada), pero no se sacan: si el
// admin restaura el título, vuelve a aparecer en su lugar. La baja FÍSICA de un título sí lo saca de las listas.
import { QueryFilter, Types } from "mongoose";
import List, { IList, IListDocument, IListItem } from "../models/List.js";
import Title from "../models/Title.js";
import { escapeRegex } from "../lib/escape-regex.js";
import { emptyUser, findPublicUsers, PublicUser } from "../lib/public-users.js";
import {
  AddItemInput,
  CreateListInput,
  ListListsInput,
  LIST_ITEMS_MAX,
  ListStatus,
  MyListsInput,
  UpdateListInput,
} from "../schemas/list.schema.js";
import { Paginated } from "../types/pagination.types.js";

const COVER_POSTERS = 4;

// ---- Formas de salida ----

export type ListPlain = IList & { _id: Types.ObjectId; createdAt: Date; updatedAt: Date };
type ListMeta = Omit<ListPlain, "items">;

// En los listados: la lista sin sus items, con el dueño, cuántos títulos tiene y los pósters de la portada.
export type ListSummary = ListMeta & {
  owner: PublicUser;
  itemsCount: number;
  posters: string[]; // los primeros 4 pósters, en el orden de la lista
  contains?: boolean; // solo en /mias?contiene=: si la lista ya tiene ese título
};

export interface ListItemView {
  titleId: Types.ObjectId;
  note: string | null;
  addedAt: Date;
  title: {
    _id: Types.ObjectId;
    title: string;
    posterUrl: string | null;
    type: string;
    releaseDate: Date | null;
  };
}

// Una lista PRIVADA ajena en la moderación (GET /listas?estado= de un admin, DF35): solo lo mínimo para saber
// que existe; sin descripción, pósters ni títulos. Lo privado es del usuario.
export type PrivateListStub = Pick<
  ListSummary,
  "_id" | "name" | "owner" | "isPublic" | "itemsCount" | "active"
>;

const toPrivateStub = ({
  _id,
  name,
  owner,
  isPublic,
  itemsCount,
  active,
}: ListSummary): PrivateListStub => ({
  _id,
  name,
  owner,
  isPublic,
  itemsCount,
  active,
});

// En el detalle (y en la respuesta de cada escritura): la lista completa con los datos de cada título.
export type ListDetail = ListMeta & {
  owner: PublicUser;
  itemsCount: number;
  items: ListItemView[];
};

interface TitleInfo {
  _id: Types.ObjectId;
  title: string;
  posterUrl?: string;
  type: string;
  releaseDate?: Date;
}

// Títulos ACTIVOS de esos ids, en un Map por id (una sola consulta). Los dados de baja o borrados no están.
async function findActiveTitles(ids: Types.ObjectId[]): Promise<Map<string, TitleInfo>> {
  const unique = [...new Set(ids.map(String))];
  const titles = unique.length
    ? await Title.find(
        { _id: { $in: unique }, active: { $ne: false } },
        { title: 1, posterUrl: 1, type: 1, releaseDate: 1 },
      ).lean<TitleInfo[]>()
    : [];
  return new Map(titles.map((title) => [String(title._id), title]));
}

const visibleItems = (items: IListItem[], titles: Map<string, TitleInfo>) =>
  items.filter((item) => titles.has(String(item.titleId)));

const withoutItems = ({ items: _items, ...meta }: ListPlain): ListMeta => meta;

// Una consulta a "user" y una a "titles" por página, sin importar cuántas listas o títulos haya.
export async function toSummaries(lists: ListPlain[], containsTitleId?: string): Promise<ListSummary[]> {
  const [owners, titles] = await Promise.all([
    findPublicUsers(lists.map((list) => list.ownerId)),
    findActiveTitles(lists.flatMap((list) => list.items.map((item) => item.titleId))),
  ]);
  return lists.map((list) => {
    const items = visibleItems(list.items, titles);
    return {
      ...withoutItems(list),
      owner: owners.get(list.ownerId) ?? emptyUser(list.ownerId),
      itemsCount: items.length,
      posters: items
        .map((item) => titles.get(String(item.titleId))?.posterUrl)
        .filter((url): url is string => !!url)
        .slice(0, COVER_POSTERS),
      ...(containsTitleId
        ? { contains: list.items.some((item) => String(item.titleId) === containsTitleId) }
        : {}),
    };
  });
}

export async function toDetail(list: IListDocument): Promise<ListDetail> {
  const plain = list.toObject() as ListPlain;
  const [owners, titles] = await Promise.all([
    findPublicUsers([plain.ownerId]),
    findActiveTitles(plain.items.map((item) => item.titleId)),
  ]);
  const items = visibleItems(plain.items, titles).map((item) => {
    const title = titles.get(String(item.titleId))!;
    return {
      titleId: item.titleId,
      note: item.note ?? null,
      addedAt: item.addedAt,
      title: {
        _id: title._id,
        title: title.title,
        posterUrl: title.posterUrl ?? null,
        type: title.type,
        releaseDate: title.releaseDate ?? null,
      },
    };
  });
  return {
    ...withoutItems(plain),
    owner: owners.get(plain.ownerId) ?? emptyUser(plain.ownerId),
    itemsCount: items.length,
    items,
  };
}

// ---- Listados ----

const ACTIVE_ONLY: QueryFilter<IListDocument> = { active: { $ne: false } };

function statusFilter(status: ListStatus): QueryFilter<IListDocument> {
  if (status === "inactivas") return { active: false };
  if (status === "todas") return {};
  return { ...ACTIVE_ONLY };
}

async function paginate(
  filter: QueryFilter<IListDocument>,
  { page, limit }: { page: number; limit: number },
  containsTitleId?: string,
): Promise<Paginated<ListSummary>> {
  const [lists, total] = await Promise.all([
    List.find(filter)
      // _id como desempate: si no, dos listas tocadas en el mismo momento podrían repetirse entre páginas.
      .sort({ updatedAt: -1, _id: 1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean<ListPlain[]>(),
    List.countDocuments(filter),
  ]);
  return {
    data: await toSummaries(lists, containsTitleId),
    meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
  };
}

// GET /api/listas, de la última tocada a la más vieja (DF34, DF35):
// - Sin `estado`: la vista pública, solo públicas y activas, para cualquier rol (admin incluido).
// - Con `estado` y quien pide es admin (moderación, /admin/listas): todas las del estado pedido; las privadas
//   ajenas, solo con lo mínimo (PrivateListStub). Las propias del admin, completas.
// - Con `estado` y quien pide no es admin: se ignora (solo públicas y activas).
export async function listLists(
  input: ListListsInput,
  isAdmin = false,
  viewerId?: string,
): Promise<Paginated<ListSummary | PrivateListStub>> {
  const moderationStatus = isAdmin ? input.estado : undefined;
  const filter = statusFilter(moderationStatus ?? "activas");
  if (!moderationStatus) filter.isPublic = true;
  if (input.ownerId) filter.ownerId = input.ownerId;
  if (input.search) filter.name = { $regex: escapeRegex(input.search), $options: "i" };
  const result = await paginate(filter, input);
  if (!moderationStatus) return result;
  return {
    ...result,
    data: result.data.map((list) =>
      !list.isPublic && list.ownerId !== viewerId ? toPrivateStub(list) : list,
    ),
  };
}

// Los títulos que el usuario tiene en cualquiera de sus listas: el Modo deslizar no los muestra (DF51).
export async function listTitleIdsInListsOf(ownerId: string): Promise<string[]> {
  const ids = await List.distinct("items.titleId", { ownerId });
  return ids.map(String);
}

// GET /api/listas/mias: todas las del usuario, públicas y privadas (también las que el admin ocultó: siguen
// siendo suyas). Con `contiene`, cada una dice si ya tiene ese título.
// Al eliminar un usuario (DF36): sus listas PRIVADAS se borran (nadie más las puede ver ni moderar, DF35). Las
// públicas quedan, con el dueño como "Usuario eliminado", y el admin las sigue moderando.
export async function deletePrivateListsOf(ownerId: string): Promise<number> {
  const { deletedCount } = await List.deleteMany({ ownerId, isPublic: false });
  return deletedCount;
}

export function listMyLists(ownerId: string, input: MyListsInput): Promise<Paginated<ListSummary>> {
  return paginate({ ownerId }, input, input.contiene);
}

// Las propias con sus títulos adentro, de la última tocada a la más vieja (la tool mis_listas del asistente, F8).
export async function listMyListDetails(ownerId: string, limit: number): Promise<ListDetail[]> {
  const lists = await List.find({ ownerId }).sort({ updatedAt: -1, _id: 1 }).limit(limit);
  return Promise.all(lists.map(toDetail));
}

// ---- Una lista ----

export function findListById(id: string): Promise<IListDocument | null> {
  return List.findById(id);
}

// ¿Están todos esos títulos en el catálogo (existen y están activos)? Devuelve los que no.
export async function findMissingTitles(titleIds: string[]): Promise<string[]> {
  const found = await findActiveTitles(titleIds.map((id) => new Types.ObjectId(id)));
  return titleIds.filter((id) => !found.has(id.toLowerCase()));
}

// "" o null en description y note = sin ese dato.
const orUndefined = (value: string | null | undefined) => value || undefined;

export function createList(ownerId: string, input: CreateListInput): Promise<IListDocument> {
  return List.create({
    ownerId,
    name: input.name,
    description: orUndefined(input.description),
    isPublic: input.isPublic,
    items: (input.items ?? []).map((item) => ({
      titleId: item.titleId,
      note: orUndefined(item.note),
    })),
  });
}

// No toca `active`: una lista oculta por moderación que pasa a privada sigue oculta (DF35).
export function updateList(list: IListDocument, input: UpdateListInput): Promise<IListDocument> {
  if (input.name !== undefined) list.set("name", input.name);
  if (input.description !== undefined) list.set("description", orUndefined(input.description));
  if (input.isPublic !== undefined) list.set("isPublic", input.isPublic);
  return list.save();
}

// Agrega al final. Atómico: el filtro exige que el título no esté, así dos pedidos a la vez (doble clic) no lo
// duplican. null = ya estaba (400); "full" = la lista llegó al tope.
export async function addItem(
  list: IListDocument,
  input: AddItemInput,
): Promise<IListDocument | null | "full"> {
  if (list.items.length >= LIST_ITEMS_MAX) return "full";
  const titleId = new Types.ObjectId(input.titleId);
  return List.findOneAndUpdate(
    { _id: list._id, "items.titleId": { $ne: titleId } },
    { $push: { items: { titleId, note: orUndefined(input.note), addedAt: new Date() } } },
    { returnDocument: "after", runValidators: true },
  );
}

// Saca un título. null = no estaba en la lista (404).
export function removeItem(list: IListDocument, titleId: string): Promise<IListDocument | null> {
  const id = new Types.ObjectId(titleId);
  return List.findOneAndUpdate(
    { _id: list._id, "items.titleId": id },
    { $pull: { items: { titleId: id } } },
    { returnDocument: "after" },
  );
}

// Reordena. El orden tiene que traer exactamente los títulos que el dueño VE (los activos): los de títulos dados
// de baja no se muestran, así que se conservan al final en su orden. false = no coincide (400).
export async function reorderItems(
  list: IListDocument,
  titleIds: string[],
): Promise<IListDocument | false> {
  const active = await findActiveTitles(list.items.map((item) => item.titleId));
  const visible = list.items.filter((item) => active.has(String(item.titleId)));
  const hidden = list.items.filter((item) => !active.has(String(item.titleId)));

  const byId = new Map(visible.map((item) => [String(item.titleId), item]));
  const wanted = titleIds.map((id) => id.toLowerCase());
  if (wanted.length !== visible.length || !wanted.every((id) => byId.has(id))) return false;

  list.set("items", [...wanted.map((id) => byId.get(id)!), ...hidden]);
  return list.save();
}

// Baja lógica (moderación del admin): oculta la lista. Repetirla no cambia la fecha de la primera baja.
export async function deactivateList(list: IListDocument): Promise<IListDocument> {
  if (!list.active) return list;
  list.set({ active: false, deletedAt: new Date() });
  return list.save();
}

export async function restoreList(list: IListDocument): Promise<IListDocument> {
  if (list.active) return list;
  list.set({ active: true, deletedAt: null });
  return list.save();
}

// Baja física: eliminación definitiva.
export async function deleteList(list: IListDocument): Promise<void> {
  await list.deleteOne();
}

// Al borrar un título para siempre, se saca de todas las listas que lo tengan (sin tocar su updatedAt: no es un
// cambio del dueño y no las tiene que subir en "recientes").
export async function removeTitleFromLists(titleId: Types.ObjectId): Promise<number> {
  const { modifiedCount } = await List.updateMany(
    { "items.titleId": titleId },
    { $pull: { items: { titleId } } },
    { timestamps: false },
  );
  return modifiedCount;
}
