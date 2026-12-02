// Subida de imágenes (F7, DF38 y DF39): multipart/form-data con multer en memoria (el archivo no toca el disco
// del servidor: va directo a R2). Un solo archivo en un campo con nombre fijo, declarado como JPG, PNG o WEBP y con
// un tope de tamaño. Cada subida arma su middleware con `createImageUpload(campo, bytes máximos)`:
//   - foto de perfil: campo "avatar", 2 MB;  - póster y backdrop de un título: campo "imagen", 5 MB.
// El controller además revisa los primeros bytes (el tipo declarado se puede falsear).
// Errores con el formato único de la SPEC: 400 si el archivo no sirve, 503 si R2 no está configurado.
import { Request, Response, NextFunction } from "express";
import multer from "multer";
import { IMAGE_MIME_TYPES, IMAGE_TYPE_MESSAGE } from "../lib/image.js";
import { sendError } from "../lib/http-errors.js";
import { r2Enabled } from "../lib/r2.js";
import { AVATAR_MAX_BYTES } from "../services/avatar.service.js";
import { TITLE_IMAGE_MAX_BYTES } from "../services/title-images.service.js";

// Lo arma el fileFilter para distinguir "tipo no permitido" de los errores propios de multer.
class UnsupportedTypeError extends Error {}

// Sin las variables de R2 no se puede subir nada: 503 antes de leer el archivo. El resto de la app sigue andando.
export function requireR2(_req: Request, res: Response, next: NextFunction): void {
  if (!r2Enabled) {
    sendError(res, 503, "La subida de imágenes no está disponible en este momento");
    return;
  }
  next();
}

function createImageUpload(field: string, maxBytes: number) {
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: maxBytes, files: 1 },
    fileFilter: (_req, file, callback) => {
      if (IMAGE_MIME_TYPES.includes(file.mimetype)) callback(null, true);
      else callback(new UnsupportedTypeError(IMAGE_TYPE_MESSAGE));
    },
  }).single(field);

  const maxMb = maxBytes / (1024 * 1024);
  const messages: Partial<Record<multer.ErrorCode, string>> = {
    LIMIT_FILE_SIZE: `La imagen no puede pesar más de ${maxMb} MB`,
    LIMIT_FILE_COUNT: "Mandá una sola imagen",
    LIMIT_UNEXPECTED_FILE: `La imagen va en el campo "${field}"`,
  };

  return function uploadImageFile(req: Request, res: Response, next: NextFunction): void {
    upload(req, res, (error: unknown) => {
      if (!error) {
        next();
        return;
      }
      if (error instanceof UnsupportedTypeError) {
        sendError(res, 400, IMAGE_TYPE_MESSAGE);
        return;
      }
      if (error instanceof multer.MulterError) {
        sendError(res, 400, messages[error.code] ?? "El archivo enviado no es válido");
        return;
      }
      // Un multipart mal armado (cortado, sin boundary...) también es un error del pedido, no del servidor.
      console.warn("[upload] multipart inválido:", error instanceof Error ? error.message : error);
      sendError(res, 400, "El archivo enviado no es válido");
    });
  };
}

export const uploadAvatarFile = createImageUpload("avatar", AVATAR_MAX_BYTES);
export const uploadTitleImageFile = createImageUpload("imagen", TITLE_IMAGE_MAX_BYTES);
