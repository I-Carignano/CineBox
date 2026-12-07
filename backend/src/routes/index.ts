// Agrupa los routers de cada recurso de la API. Las entidades nuevas se montan acá, no en server.ts.
import { Router } from "express";
import titlesRouter from "./titles.routes.js";
import tmdbRouter from "./tmdb.routes.js";
import ratingsRouter from "./ratings.routes.js";
import listsRouter from "./lists.routes.js";
import profileRouter from "./profile.routes.js";
import sessionsRouter from "./sessions.routes.js";
import docsRouter from "./docs.routes.js";
import agentRouter from "./agent.routes.js";
import homeRouter from "./home.routes.js";
import swipeRouter from "./swipe.routes.js";
import quizRouter from "./quiz.routes.js";
import communityRouter from "./community.routes.js";
import { googleEnabled } from "../lib/auth.js";

const router = Router();

router.use("/titulos", titlesRouter);
router.use("/tmdb", tmdbRouter);
router.use("/calificaciones", ratingsRouter);
router.use("/listas", listsRouter);
router.use("/perfil", profileRouter);
router.use("/sesiones", sessionsRouter);
// Secciones de la home (F9, DF45).
router.use("/inicio", homeRouter);
// Modo deslizar (F10, DF51).
router.use("/deslizar", swipeRouter);
// "¿Qué veo hoy?" (F10, DF54).
router.use("/que-veo-hoy", quizRouter);
// Comunidad (DF72): reseñas, listas, críticos y perfiles públicos, solo lectura.
router.use("/comunidad", communityRouter);
// Asistente conversacional (F8, DF43).
router.use("/agente", agentRouter);
// Swagger 2.0 (F6, DF18): la interfaz en /api/docs y la especificación en /api/docs/swagger.json.
router.use("/docs", docsRouter);

// El front no tiene .env: acá se entera de qué login social está habilitado (Google es opcional).
router.get("/config", (_req, res) => {
  res.json({ googleEnabled });
});

export default router;
