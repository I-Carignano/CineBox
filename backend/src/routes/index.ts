// Agrupa los routers de cada recurso de la API. Las entidades nuevas se montan acá, no en server.ts.
import { Router } from "express";
import moviesRouter from "./movies.routes.js";
import titlesRouter from "./titles.routes.js";
import tmdbRouter from "./tmdb.routes.js";
import profileRouter from "./profile.routes.js";
import { googleEnabled } from "../lib/auth.js";

const router = Router();

// DEPRECADA (F3): /api/peliculas sigue andando solo porque el front todavía la usa; se reemplaza por
// /api/titulos en feat/f3-titulos-frontend y después se borra.
router.use("/peliculas", moviesRouter);
router.use("/titulos", titlesRouter);
router.use("/tmdb", tmdbRouter);
router.use("/perfil", profileRouter);

// El front no tiene .env: acá se entera de qué login social está habilitado (Google es opcional).
router.get("/config", (_req, res) => {
  res.json({ googleEnabled });
});

export default router;
