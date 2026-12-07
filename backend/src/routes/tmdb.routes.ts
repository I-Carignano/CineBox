// Rutas de TMDB (F3): búsqueda pública e import de populares solo para admin y superadmin.
// El alta bajo demanda de un título vive en /api/titulos/tmdb/:type/:tmdbId (titles.routes.ts).
import { Router } from "express";
import { searchTmdb, importFromTmdb } from "../controllers/tmdb.controller.js";
import { validateBody, validateQuery } from "../middlewares/validate.js";
import { authMiddleware, requireRole } from "../middlewares/auth.middleware.js";
import { ADMIN_ROLES } from "../lib/roles.js";
import { importTmdbSchema, searchTmdbQuerySchema } from "../schemas/tmdb.schema.js";

const router = Router();

router.get("/buscar", validateQuery(searchTmdbQuerySchema), searchTmdb);
// authMiddleware (401) → requireRole (403) → validación (400). Un user recibe 403.
router.post(
  "/importar",
  authMiddleware,
  requireRole(...ADMIN_ROLES),
  validateBody(importTmdbSchema),
  importFromTmdb,
);

export default router;
