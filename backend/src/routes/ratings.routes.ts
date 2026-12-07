// Mapeo entre (método HTTP + ruta) y controller de calificaciones (PLAN §1.2). Sin lógica de negocio acá.
// POST / crea la propia (409 si ya existe); PUT /titulo/:titleId es el upsert que usa el front.
// Lecturas públicas (optionalAuth: el dueño y el admin ven un poco más). Escrituras con sesión (401 sin ella);
// que sea la propia o que quien pide sea admin lo decide el controller (403). Moderación (restaurar) solo admin.
// Orden: las rutas fijas (/mias, /titulo/...) van antes de /:id para que no las tome como un id.
import { Router } from "express";
import {
  listReviews,
  listMyRatings,
  getTitleSummary,
  upsertRating,
  createRating,
  getRatingById,
  updateRating,
  deleteRating,
  restoreRating,
} from "../controllers/ratings.controller.js";
import { validateBody, validateQuery } from "../middlewares/validate.js";
import { authMiddleware, optionalAuth, requireRole } from "../middlewares/auth.middleware.js";
import { ADMIN_ROLES } from "../lib/roles.js";
import {
  upsertRatingSchema,
  createRatingSchema,
  updateRatingSchema,
  listRatingsQuerySchema,
  myRatingsQuerySchema,
  summaryQuerySchema,
  deleteRatingQuerySchema,
} from "../schemas/rating.schema.js";

const router = Router();

router.get("/", optionalAuth, validateQuery(listRatingsQuerySchema), listReviews);
router.get("/mias", authMiddleware, validateQuery(myRatingsQuerySchema), listMyRatings);
router.get(
  "/titulo/:titleId/resumen",
  optionalAuth,
  validateQuery(summaryQuerySchema),
  getTitleSummary,
);
router.post("/", authMiddleware, validateBody(createRatingSchema), createRating);
router.put("/titulo/:titleId", authMiddleware, validateBody(upsertRatingSchema), upsertRating);
router.get("/:id", optionalAuth, getRatingById);
router.patch("/:id", authMiddleware, validateBody(updateRatingSchema), updateRating);
// DELETE: el dueño borra la suya (física); el admin oculta una ajena (lógica) o la borra con ?permanente=true.
router.delete("/:id", authMiddleware, validateQuery(deleteRatingQuerySchema), deleteRating);
router.patch("/:id/restaurar", authMiddleware, requireRole(...ADMIN_ROLES), restoreRating);

export default router;
