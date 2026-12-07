// Documentación de la API (F6, DF18): Swagger UI en /api/docs y la especificación Swagger 2.0 en
// /api/docs/swagger.json. Pública, como pide la consigna ("servida desde el backend").
import { Router } from "express";
import swaggerUi from "swagger-ui-express";
import { swaggerSpec } from "../docs/swagger.js";

const router = Router();

router.get("/swagger.json", (_req, res) => {
  res.json(swaggerSpec);
});

router.use(
  "/",
  swaggerUi.serve,
  swaggerUi.setup(swaggerSpec, {
    customSiteTitle: "CineBox API · Swagger",
    // validatorUrl: null = sin el badge que manda la URL de la spec a validator.swagger.io (servicio externo).
    swaggerOptions: { docExpansion: "none", validatorUrl: null },
  }),
);

export default router;
