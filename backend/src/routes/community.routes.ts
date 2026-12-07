// Rutas de la Comunidad (DF72), montadas en /api/comunidad. Todo es público y de solo lectura: no hay authMiddleware
// ni escrituras.
import { Router } from "express";
import { getCritics, getLists, getReviews, getUser } from "../controllers/community.controller.js";
import { validateParams, validateQuery } from "../middlewares/validate.js";
import {
  communityCriticsQuerySchema,
  communityListsQuerySchema,
  communityReviewsQuerySchema,
  communityUserParamsSchema,
} from "../schemas/community.schema.js";

const router = Router();

router.get("/resenas", validateQuery(communityReviewsQuerySchema), getReviews);
router.get("/listas", validateQuery(communityListsQuerySchema), getLists);
router.get("/criticos", validateQuery(communityCriticsQuerySchema), getCritics);
router.get("/usuarios/:id", validateParams(communityUserParamsSchema), getUser);

export default router;
