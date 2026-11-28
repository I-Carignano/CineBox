// Controller de listas = capa HTTP: lee req, decide permisos (dueño / admin / visibilidad, DF09) y traduce el
// resultado del service a status + JSON. Sin try/catch: Express 5 manda los errores al errorHandler (500).
// Reglas:
//   - Ver: una lista pública y activa, cualquiera. Una privada, o una que el admin ocultó, solo el dueño y el
//     admin; para cualquier otro es 404 (no 403), así no se revela que existe.
//   - Editar (nombre, descripción, visibilidad, títulos y orden): SOLO el dueño. Cualquier otro que la puede ver,
//     admin incluido, recibe 403: el admin no arma listas ajenas, solo las modera.
//   - Borrar: el dueño la borra para siempre; el admin modera (DELETE = ocultar, ?permanente=true = borrar,
//     /restaurar = volver a mostrarla).
import { Request, Response } from "express";
import { isValidObjectId } from "mongoose";
import * as listsService from "../services/lists.service.js";
import { sendError } from "../lib/http-errors.js";
import { isAdmin } from "../lib/roles.js";
import { IListDocument } from "../models/List.js";
import {
  AddItemInput,
  CreateListInput,
  DeleteListQuery,
  LIST_ITEMS_MAX,
  ListListsInput,
  MyListsInput,
  ReorderItemsInput,
  UpdateListInput,
} from "../schemas/list.schema.js";

const isOwner = (req: Request, list: IListDocument): boolean => !!req.user && list.ownerId === req.user.id;

// ---- Ayudas: cada una responde el error y devuelve null si algo no va ----

// Lista por id que quien pide puede VER: 400 id inválido; 404 si no existe, o si es privada u oculta y quien
// pide no es el dueño ni admin.
async function findVisibleOrReply(req: Request<{ id: string }>, res: Response): Promise<IListDocument | null> {
  if (!isValidObjectId(req.params.id)) {
    sendError(res, 400, "El id no es válido");
    return null;
  }
  const list = await listsService.findListById(req.params.id);
  const privileged = !!list && (isOwner(req, list) || isAdmin(req.user));
  if (!list || (!privileged && (!list.isPublic || !list.active))) {
    sendError(res, 404, "Lista no encontrada");
    return null;
  }
  return list;
}

// Para editar: además de verla, tiene que ser suya (403 para cualquier otro, admin incluido).
async function findOwnedOrReply(req: Request<{ id: string }>, res: Response): Promise<IListDocument | null> {
  const list = await findVisibleOrReply(req, res);
  if (!list) return null;
  if (!isOwner(req, list)) {
    sendError(res, 403, "No tenés permisos para modificar una lista de otro usuario");
    return null;
  }
  return list;
}

// Para borrar: el dueño o un admin (moderación). 403 para otro user.
async function findDeletableOrReply(req: Request<{ id: string }>, res: Response): Promise<IListDocument | null> {
  const list = await findVisibleOrReply(req, res);
  if (!list) return null;
  if (!isOwner(req, list) && !isAdmin(req.user)) {
    sendError(res, 403, "No tenés permisos para borrar una lista de otro usuario");
    return null;
  }
  return list;
}

// ---- Handlers ----

// GET /api/listas: públicas. El admin ve también las privadas y puede pedir ?estado= (lo decide el service).
export async function listLists(req: Request, res: Response): Promise<void> {
  res.status(200).json(await listsService.listLists(res.locals.query as ListListsInput, isAdmin(req.user)));
}

// GET /api/listas/mias (authMiddleware garantiza req.user).
export async function listMyLists(req: Request, res: Response): Promise<void> {
  res.status(200).json(await listsService.listMyLists(req.user!.id, res.locals.query as MyListsInput));
}

// GET /api/listas/:id
export async function getListById(req: Request<{ id: string }>, res: Response): Promise<void> {
  const list = await findVisibleOrReply(req, res);
  if (list) res.status(200).json(await listsService.toDetail(list));
}

// POST /api/listas: la lista es de quien la crea (ownerId = req.user.id, nunca del body). Los títulos que trae
// tienen que estar en el catálogo (404 si alguno no existe o está dado de baja).
export async function createList(req: Request<{}, {}, CreateListInput>, res: Response): Promise<void> {
  const missing = await listsService.findMissingTitles((req.body.items ?? []).map((item) => item.titleId));
  if (missing.length > 0) {
    sendError(res, 404, `Título no encontrado: ${missing.join(", ")}`);
    return;
  }
  const list = await listsService.createList(req.user!.id, req.body);
  res.status(201).json(await listsService.toDetail(list));
}

// PATCH /api/listas/:id: nombre, descripción o visibilidad (solo el dueño).
export async function updateList(req: Request<{ id: string }, {}, UpdateListInput>, res: Response): Promise<void> {
  const list = await findOwnedOrReply(req, res);
  if (!list) return;
  res.status(200).json(await listsService.toDetail(await listsService.updateList(list, req.body)));
}

// POST /api/listas/:id/items: agrega un título al final (201 con la lista).
export async function addItem(req: Request<{ id: string }, {}, AddItemInput>, res: Response): Promise<void> {
  const list = await findOwnedOrReply(req, res);
  if (!list) return;
  // Solo se agrega lo que está en el catálogo: un título dado de baja da 404 también para el admin.
  if ((await listsService.findMissingTitles([req.body.titleId])).length > 0) {
    sendError(res, 404, "Título no encontrado");
    return;
  }

  const updated = await listsService.addItem(list, req.body);
  if (updated === "full") {
    sendError(res, 400, `Una lista admite hasta ${LIST_ITEMS_MAX} títulos`);
    return;
  }
  if (!updated) {
    sendError(res, 400, "El título ya está en la lista");
    return;
  }
  res.status(201).json(await listsService.toDetail(updated));
}

// DELETE /api/listas/:id/items/:titleId: saca un título (200 con la lista).
export async function removeItem(req: Request<{ id: string; titleId: string }>, res: Response): Promise<void> {
  const list = await findOwnedOrReply(req, res);
  if (!list) return;
  if (!isValidObjectId(req.params.titleId)) {
    sendError(res, 400, "El id del título no es válido");
    return;
  }
  const updated = await listsService.removeItem(list, req.params.titleId);
  if (!updated) {
    sendError(res, 404, "El título no está en la lista");
    return;
  }
  res.status(200).json(await listsService.toDetail(updated));
}

// PUT /api/listas/:id/items/orden: { titleIds } con los mismos títulos que se ven en la lista, en el orden nuevo.
export async function reorderItems(req: Request<{ id: string }, {}, ReorderItemsInput>, res: Response): Promise<void> {
  const list = await findOwnedOrReply(req, res);
  if (!list) return;
  const updated = await listsService.reorderItems(list, req.body.titleIds);
  if (!updated) {
    sendError(res, 400, "Los datos enviados no son válidos", {
      titleIds: ["Tienen que ser exactamente los títulos de la lista, cada uno una vez"],
    });
    return;
  }
  res.status(200).json(await listsService.toDetail(updated));
}

// DELETE /api/listas/:id
//   - Dueño: la borra para siempre (204), sea o no admin.
//   - Admin sobre una ajena: baja lógica = ocultarla (200); con ?permanente=true, baja física (204).
export async function deleteList(req: Request<{ id: string }>, res: Response): Promise<void> {
  const list = await findDeletableOrReply(req, res);
  if (!list) return;

  const { permanente } = res.locals.query as DeleteListQuery;
  if (isOwner(req, list) || permanente) {
    await listsService.deleteList(list);
    res.status(204).send();
    return;
  }
  res.status(200).json(await listsService.toDetail(await listsService.deactivateList(list)));
}

// PATCH /api/listas/:id/restaurar (solo admin): vuelve a mostrar una lista oculta.
export async function restoreList(req: Request<{ id: string }>, res: Response): Promise<void> {
  const list = await findVisibleOrReply(req, res);
  if (!list) return;
  res.status(200).json(await listsService.toDetail(await listsService.restoreList(list)));
}
