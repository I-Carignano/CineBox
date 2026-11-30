// Subida de la foto de perfil (F7, DF38): multipart/form-data con multer en memoria (el archivo no toca el disco
// del servidor: va directo a R2). Un solo archivo en el campo "avatar", de hasta 2 MB, declarado como JPG, PNG o
// WEBP. El controller además revisa los primeros bytes (el tipo declarado se puede falsear).
// Errores con el formato único de la SPEC: 400 si el archivo no sirve, 503 si R2 no está configurado.
import { Request, Response, NextFunction } from "express";
import multer from "multer";
import { sendError } from "../lib/http-errors.js";
import { r2Enabled } from "../lib/r2.js";
import { AVATAR_MAX_BYTES, AVATAR_MIME_TYPES } from "../services/avatar.service.js";

export const AVATAR_TYPE_MESSAGE = "La imagen tiene que ser JPG, PNG o WEBP";

// Lo arma el fileFilter para distinguir "tipo no permitido" de los errores propios de multer.
class UnsupportedTypeError extends Error {}

const avatarUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: AVATAR_MAX_BYTES, files: 1 },
  fileFilter: (_req, file, callback) => {
    if (AVATAR_MIME_TYPES.includes(file.mimetype)) callback(null, true);
    else callback(new UnsupportedTypeError(AVATAR_TYPE_MESSAGE));
  },
}).single("avatar");

// Sin las variables de R2 no se puede subir nada: 503 antes de leer el archivo. El resto de la app sigue andando.
export function requireR2(_req: Request, res: Response, next: NextFunction): void {
  if (!r2Enabled) {
    sendError(res, 503, "La subida de imágenes no está disponible en este momento");
    return;
  }
  next();
}

export function uploadAvatarFile(req: Request, res: Response, next: NextFunction): void {
  avatarUpload(req, res, (error: unknown) => {
    if (!error) {
      next();
      return;
    }
    if (error instanceof UnsupportedTypeError) {
      sendError(res, 400, AVATAR_TYPE_MESSAGE);
      return;
    }
    if (error instanceof multer.MulterError) {
      const messages: Partial<Record<multer.ErrorCode, string>> = {
        LIMIT_FILE_SIZE: "La imagen no puede pesar más de 2 MB",
        LIMIT_FILE_COUNT: "Mandá una sola imagen",
        LIMIT_UNEXPECTED_FILE: 'La imagen va en el campo "avatar"',
      };
      sendError(res, 400, messages[error.code] ?? "El archivo enviado no es válido");
      return;
    }
    // Un multipart mal armado (cortado, sin boundary...) también es un error del pedido, no del servidor.
    console.warn("[upload] multipart inválido:", error instanceof Error ? error.message : error);
    sendError(res, 400, "El archivo enviado no es válido");
  });
}
