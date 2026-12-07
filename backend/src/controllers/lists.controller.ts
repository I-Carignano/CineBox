// Controller de listas = capa HTTP: lee req, decide permisos (dueño / admin / visibilidad, DF09, DF35) y traduce
// el resultado del service a status + JSON. Sin try/catch: Express 5 manda los errores al errorHandler (500).
// Reglas (DF35: lo privado es del usuario; el admin modera solo listas públicas):
//   - Ver: una lista pública y activa, cualquiera. Una pública oculta por moderación, el dueño y el admin. Una
//     PRIVADA, solo su dueño (admin incluido: 404 para cualquier otro, así no se revela qué tiene).
//   - Crear (POST): siempre a nombre de quien pide (el admin también: listas editoriales de CineBox).
//   - Editar (nombre, descripción, visibilidad, títulos y orden): el dueño, o admin y superadmin sobre una ajena
//     PÚBLICA (DF59). Un user sobre una ajena que puede ver, 403; sobre una que no puede ver, 404. Una PRIVADA ajena
//     no se toca ni siquiera siendo admin: 403 (DF35).
//   - Borrar: el dueño la borra para siempre. Sobre una ajena PÚBLICA, admin y superadmin la ocultan (DELETE), la
//     restauran (/restaurar) o la borran (?permanente=true), igual que en títulos y reseñas. Sobre una ajena PRIVADA,
//     ninguna moderación: 403 para admin y superadmin.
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

const isOwner = (req: Request, list: IListDocument): boolean =>
  !!req.user && list.ownerId === req.user.id;

const PRIVATE_LIST_MESSAGE = "Las listas privadas son de su dueño: no se pueden moderar";

// ¿Quien pide puede VER esta lista? El dueño siempre; una pública activa, cualquiera; una pública oculta, el admin.
const canSee = (req: Request, list: IListDocument): boolean =>
  isOwner(req, list) || (list.isPublic && (list.active || isAdmin(req.user)));

// ---- Ayudas: cada una responde el error y devuelve null si algo no va ----

// Lista por id, sin mirar quién pide: 400 id inválido; 404 si no existe.
async function findByIdOrReply(
  req: Request<{ id: string }>,
  res: Response,
): Promise<IListDocument | null> {
  if (!isValidObjectId(req.params.id)) {
    sendError(res, 400, "El id no es válido");
    return null;
  }
  const list = await listsService.findListById(req.params.id);
  if (!list) {
    sendError(res, 404, "Lista no encontrada");
    return null;
  }
  return list;
}

// Lista que quien pide puede VER: 404 también si existe pero no la puede ver (privada ajena, u oculta).
async function findVisibleOrReply(
  req: Request<{ id: string }>,
  res: Response,
): Promise<IListDocument | null> {
  const list = await findByIdOrReply(req, res);
  if (!list) return null;
  if (!canSee(req, list)) {
    sendError(res, 404, "Lista no encontrada");
    return null;
  }
  return list;
}

// Para escribir (editar o borrar): el dueño, o admin y superadmin sobre una PÚBLICA ajena (DF59).
//   - Un user sobre una ajena que ve: 403; sobre una que no ve: 404 (no se revela que existe).
//   - Admin sobre una PRIVADA ajena: 403 (DF35, lo privado es del usuario).
// `action` arma el mensaje del 403 ("modificar" / "borrar").
async function findWritableOrReply(
  req: Request<{ id: string }>,
  res: Response,
  action: "modificar" | "borrar",
): Promise<IListDocument | null> {
  const list = await findByIdOrReply(req, res);
  if (!list) return null;
  if (isOwner(req, list)) return list;

  if (!isAdmin(req.user)) {
    if (canSee(req, list))
      sendError(res, 403, `No tenés permisos para ${action} una lista de otro usuario`);
    else sendError(res, 404, "Lista no encontrada");
    return null;
  }
  if (!list.isPublic) {
    sendError(res, 403, PRIVATE_LIST_MESSAGE);
    return null;
  }
  return list;
}

// ---- Handlers ----

// GET /api/listas: públicas y activas. Solo un admin que manda ?estado= ve también las privadas, y las ajenas
// con lo mínimo (lo decide el service).
export async function listLists(req: Request, res: Response): Promise<void> {
  res
    .status(200)
    .json(
      await listsService.listLists(
        res.locals.query as ListListsInput,
        isAdmin(req.user),
        req.user?.id,
      ),
    );
}

// GET /api/listas/mias (authMiddleware garantiza req.user).
export async function listMyLists(req: Request, res: Response): Promise<void> {
  res
    .status(200)
    .json(await listsService.listMyLists(req.user!.id, res.locals.query as MyListsInput));
}

// GET /api/listas/:id
export async function getListById(req: Request<{ id: string }>, res: Response): Promise<void> {
  const list = await findVisibleOrReply(req, res);
  if (list) res.status(200).json(await listsService.toDetail(list));
}

// POST /api/listas: la lista es de quien la crea (ownerId = req.user.id, nunca del body). Los títulos que trae
// tienen que estar en el catálogo (404 si alguno no existe o está dado de baja).
export async function createList(
  req: Request<{}, {}, CreateListInput>,
  res: Response,
): Promise<void> {
  const missing = await listsService.findMissingTitles(
    (req.body.items ?? []).map((item) => item.titleId),
  );
  if (missing.length > 0) {
    sendError(res, 404, `Título no encontrado: ${missing.join(", ")}`);
    return;
  }
  const list = await listsService.createList(req.user!.id, req.body);
  res.status(201).json(await listsService.toDetail(list));
}

// PATCH /api/listas/:id: nombre, descripción o visibilidad (el dueño, o un admin sobre una pública ajena).
export async function updateList(
  req: Request<{ id: string }, {}, UpdateListInput>,
  res: Response,
): Promise<void> {
  const list = await findWritableOrReply(req, res, "modificar");
  if (!list) return;
  res.status(200).json(await listsService.toDetail(await listsService.updateList(list, req.body)));
}

// POST /api/listas/:id/items: agrega un título al final (201 con la lista).
export async function addItem(
  req: Request<{ id: string }, {}, AddItemInput>,
  res: Response,
): Promise<void> {
  const list = await findWritableOrReply(req, res, "modificar");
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
export async function removeItem(
  req: Request<{ id: string; titleId: string }>,
  res: Response,
): Promise<void> {
  const list = await findWritableOrReply(req, res, "modificar");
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
export async function reorderItems(
  req: Request<{ id: string }, {}, ReorderItemsInput>,
  res: Response,
): Promise<void> {
  const list = await findWritableOrReply(req, res, "modificar");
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
//   - User sobre una ajena: 403 si la puede ver; 404 si no (privada u oculta: no se revela que existe).
//   - Admin o superadmin sobre una ajena PRIVADA: 403 (DF35).
//   - Admin o superadmin sobre una ajena PÚBLICA: baja lógica = ocultarla (200, idempotente). Con
//     ?permanente=true, baja física (204).
export async function deleteList(req: Request<{ id: string }>, res: Response): Promise<void> {
  const list = await findWritableOrReply(req, res, "borrar");
  if (!list) return;

  const { permanente } = res.locals.query as DeleteListQuery;
  if (isOwner(req, list) || permanente) {
    await listsService.deleteList(list);
    res.status(204).send();
    return;
  }
  res.status(200).json(await listsService.toDetail(await listsService.deactivateList(list)));
}

// PATCH /api/listas/:id/restaurar (la ruta exige admin o superadmin): vuelve a mostrar una lista oculta.
// Una privada ajena no se modera (403, DF35): si estaba oculta, sigue oculta hasta que su dueño la vuelva pública.
export async function restoreList(req: Request<{ id: string }>, res: Response): Promise<void> {
  const list = await findByIdOrReply(req, res);
  if (!list) return;
  if (!list.isPublic && !isOwner(req, list)) {
    sendError(res, 403, PRIVATE_LIST_MESSAGE);
    return;
  }
  res.status(200).json(await listsService.toDetail(await listsService.restoreList(list)));
}
