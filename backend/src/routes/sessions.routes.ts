// Rutas de sesiones: /api/sesiones. Todas con sesión (401 sin ella). Las propias, para cualquier rol; las de otro
// usuario (/usuario/:userId), solo admin y superadmin (403 para user); a quién puede gestionar el admin lo decide
// el controller (DF17). Ninguna devuelve tokens (DF37).
// Orden: /otras y /usuario/... van antes de /:id.
import { Router } from "express";
import {
  listMySessions,
  revokeMySession,
  revokeMyOtherSessions,
  listUserSessions,
  revokeUserSession,
  revokeAllUserSessions,
} from "../controllers/sessions.controller.js";
import { authMiddleware, requireRole } from "../middlewares/auth.middleware.js";
import { ADMIN_ROLES } from "../lib/roles.js";

const router = Router();
const onlyAdmin = [authMiddleware, requireRole(...ADMIN_ROLES)];

router.get("/", authMiddleware, listMySessions);
router.delete("/otras", authMiddleware, revokeMyOtherSessions);
router.get("/usuario/:userId", onlyAdmin, listUserSessions);
router.delete("/usuario/:userId", onlyAdmin, revokeAllUserSessions);
router.delete("/usuario/:userId/:sessionId", onlyAdmin, revokeUserSession);
router.delete("/:id", authMiddleware, revokeMySession);

export default router;
