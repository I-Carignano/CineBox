// Rutas del Modo deslizar (F10, DF51 y DF53), montadas en /api/deslizar. Con sesión: el mazo depende de lo que ya marcaste.
// No hay POST: cada marca se guarda con PUT /api/calificaciones/titulo/:titleId.
import { Router } from "express";
import { getDeck } from "../controllers/swipe.controller.js";
import { authMiddleware } from "../middlewares/auth.middleware.js";
import { validateQuery } from "../middlewares/validate.js";
import { swipeQuerySchema } from "../schemas/swipe.schema.js";

const router = Router();

router.get("/", authMiddleware, validateQuery(swipeQuerySchema), getDeck);

export default router;
