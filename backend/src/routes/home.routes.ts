// Rutas de la home (F9, DF45 y DF46), montadas en /api/inicio. Una por sección: lo que no depende del usuario es público y
// lo personalizado pide sesión.
import { Router } from "express";
import { getPopular, getRecommended, getTmdbTrending, getTrending } from "../controllers/home.controller.js";
import { authMiddleware } from "../middlewares/auth.middleware.js";
import { validateQuery } from "../middlewares/validate.js";
import { homeSectionQuerySchema, tmdbTrendingQuerySchema } from "../schemas/home.schema.js";

const router = Router();
const validate = validateQuery(homeSectionQuerySchema);

router.get("/tmdb-tendencias", validateQuery(tmdbTrendingQuerySchema), getTmdbTrending);
router.get("/recomendados", authMiddleware, validate, getRecommended);
router.get("/tendencias", validate, getTrending);
router.get("/populares", validate, getPopular);

export default router;
