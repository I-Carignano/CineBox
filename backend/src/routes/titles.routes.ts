// Mapeo entre (método HTTP + ruta) y controller de títulos (PLAN §1.1). Sin lógica de negocio acá.
// Lectura pública (solo activos; el admin puede pedir también los dados de baja); escritura solo para admin
// y superadmin (DF08): authMiddleware (401) → requireRole (403) → validación (400).
import { Router } from "express";
import {
  listTitles,
  getTitleFilters,
  getTitleById,
  createTitle,
  replaceTitle,
  updateTitle,
  deleteTitle,
  restoreTitle,
  uploadTitlePoster,
  uploadTitleBackdrop,
  deleteTitlePoster,
  deleteTitleBackdrop,
} from "../controllers/titles.controller.js";
import { getOrImportTmdbTitle } from "../controllers/tmdb.controller.js";
import { requireR2, uploadTitleImageFile } from "../middlewares/upload.js";
import { validateBody, validateQuery } from "../middlewares/validate.js";
import { authMiddleware, optionalAuth, requireRole } from "../middlewares/auth.middleware.js";
import { ADMIN_ROLES } from "../lib/roles.js";
import {
  createTitleSchema,
  updateTitleSchema,
  listTitlesQuerySchema,
  deleteTitleQuerySchema,
} from "../schemas/title.schema.js";

const router = Router();
// El CRUD de títulos es del admin: un user logueado recibe 403 en cualquier escritura (DF14: el cacheo de
// TMDB será una operación del sistema, no este CRUD).
const onlyAdmin = [authMiddleware, requireRole(...ADMIN_ROLES)];

// optionalAuth en las lecturas: sin sesión (o con user) se ven solo los activos; el admin puede pedir más.
router.get("/", optionalAuth, validateQuery(listTitlesQuerySchema), listTitles);
// Opciones de los filtros de Descubrir (DF56): pública y antes de "/:id", que si no lo leería como un id.
router.get("/filtros", getTitleFilters);
// Alta bajo demanda desde TMDB (DF13): pública porque guardar en caché es una operación del sistema (DF14),
// no el CRUD. Va antes de "/:id" para que se lea primero.
router.get("/tmdb/:type/:tmdbId", optionalAuth, getOrImportTmdbTitle);
router.get("/:id", optionalAuth, getTitleById);
router.post("/", onlyAdmin, validateBody(createTitleSchema), createTitle);
router.put("/:id", onlyAdmin, validateBody(createTitleSchema), replaceTitle);
router.patch("/:id", onlyAdmin, validateBody(updateTitleSchema), updateTitle);
// DELETE = baja lógica; DELETE ?permanente=true = baja física (misma query que películas). PATCH /:id/restaurar deshace la baja lógica.
router.delete("/:id", onlyAdmin, validateQuery(deleteTitleQuerySchema), deleteTitle);
router.patch("/:id/restaurar", onlyAdmin, restoreTitle);
// Póster y backdrop de los títulos cargados a mano (F7, DF39). Orden: sesión (401) → rol (403) → R2 configurado (503)
// → archivo (400) → título (400/404) → origen TMDB (409). Borrar no necesita R2: solo saca la URL.
router.put("/:id/poster", onlyAdmin, requireR2, uploadTitleImageFile, uploadTitlePoster);
router.put("/:id/backdrop", onlyAdmin, requireR2, uploadTitleImageFile, uploadTitleBackdrop);
router.delete("/:id/poster", onlyAdmin, deleteTitlePoster);
router.delete("/:id/backdrop", onlyAdmin, deleteTitleBackdrop);

export default router;
