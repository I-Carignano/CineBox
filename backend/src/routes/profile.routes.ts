// Rutas del perfil del usuario logueado: /api/perfil. Sin lógica de negocio acá.
import { Router } from "express";
import {
  deleteMyAvatar,
  getMySummary,
  setPassword,
  uploadMyAvatar,
} from "../controllers/profile.controller.js";
import { authMiddleware } from "../middlewares/auth.middleware.js";
import { requireR2, uploadAvatarFile } from "../middlewares/upload.js";
import { validateBody } from "../middlewares/validate.js";
import { setPasswordSchema } from "../schemas/profile.schema.js";

const router = Router();

// Cualquier usuario logueado (user, admin o superadmin) puede agregarse una contraseña a su propia cuenta.
router.post("/contrasena", authMiddleware, validateBody(setPasswordSchema), setPassword);

// Resumen del encabezado del perfil: contadores y nivel (F7, DF41). Cualquier usuario logueado, el suyo.
router.get("/resumen", authMiddleware, getMySummary);

// Foto de perfil (F7, DF38), siempre la propia. Orden: sesión (401) → R2 configurado (503) → archivo (400).
router.post("/avatar", authMiddleware, requireR2, uploadAvatarFile, uploadMyAvatar);
router.delete("/avatar", authMiddleware, deleteMyAvatar);

export default router;
