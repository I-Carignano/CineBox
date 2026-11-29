// Mapeo entre (método HTTP + ruta) y controller de listas (PLAN §1.3). Sin lógica de negocio acá.
// Lecturas públicas (optionalAuth: el dueño ve sus privadas; el admin, las públicas ocultas). Escrituras con
// sesión (401 sin ella); dueño / admin / superadmin y pública / privada lo decide el controller (403, DF35).
// Restaurar, solo admin o superadmin.
// Orden: /mias va antes de /:id para que no la tome como un id.
import { Router } from "express";
import {
  listLists,
  listMyLists,
  getListById,
  createList,
  updateList,
  addItem,
  removeItem,
  reorderItems,
  deleteList,
  restoreList,
} from "../controllers/lists.controller.js";
import { validateBody, validateQuery } from "../middlewares/validate.js";
import { authMiddleware, optionalAuth, requireRole } from "../middlewares/auth.middleware.js";
import { ADMIN_ROLES } from "../lib/roles.js";
import {
  createListSchema,
  updateListSchema,
  addItemSchema,
  reorderItemsSchema,
  listListsQuerySchema,
  myListsQuerySchema,
  deleteListQuerySchema,
} from "../schemas/list.schema.js";

const router = Router();

router.get("/", optionalAuth, validateQuery(listListsQuerySchema), listLists);
router.get("/mias", authMiddleware, validateQuery(myListsQuerySchema), listMyLists);
router.post("/", authMiddleware, validateBody(createListSchema), createList);
router.get("/:id", optionalAuth, getListById);
router.patch("/:id", authMiddleware, validateBody(updateListSchema), updateList);
// DELETE: el dueño borra la suya (física); sobre una ajena pública, el admin la oculta (lógica) y solo el
// superadmin la borra con ?permanente=true. Las privadas ajenas no se moderan (403).
router.delete("/:id", authMiddleware, validateQuery(deleteListQuerySchema), deleteList);
router.patch("/:id/restaurar", authMiddleware, requireRole(...ADMIN_ROLES), restoreList);
// Títulos de la lista.
router.post("/:id/items", authMiddleware, validateBody(addItemSchema), addItem);
router.put("/:id/items/orden", authMiddleware, validateBody(reorderItemsSchema), reorderItems);
router.delete("/:id/items/:titleId", authMiddleware, removeItem);

export default router;
