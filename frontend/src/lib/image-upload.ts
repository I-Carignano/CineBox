// Validación y mensajes de error para subir imágenes (F7, DF38 y DF39). Los comparten la foto de perfil
// (AvatarUploader, 2 MB) y el póster y el fondo de los títulos (TitleImageUploader, 5 MB). El backend vuelve a
// validar tipo y tamaño: esto es para avisar rápido, no por seguridad.
import { getErrorMessage, getErrorStatus } from "./api";

export const TITLE_IMAGE_MAX_BYTES = 5 * 1024 * 1024; // 5 MB, el mismo límite del backend (DF39)

export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

// null = sirve; si no, el mensaje para mostrar.
export const validateImageFile = (file: File, maxBytes: number): string | null => {
  if (!IMAGE_TYPES.includes(file.type)) return "La imagen tiene que ser JPG, PNG o WEBP";
  if (file.size > maxBytes) return `La imagen no puede pesar más de ${maxBytes / (1024 * 1024)} MB`;
  return null;
};

interface UploadErrorOptions {
  maxMb: number;
  // Lo que se muestra si el error no es de los conocidos (5xx, etc.).
  fallback: string;
  // Para el 503 ("La subida de fotos no está disponible..."): fotos, imágenes.
  noun?: string;
}

// Mensaje claro para cada error del back. Los 400, 403, 404 y 409 ya vienen en castellano y dicen qué pasó.
export const uploadErrorMessage = (
  err: unknown,
  { maxMb, fallback, noun = "imágenes" }: UploadErrorOptions,
): string => {
  const status = getErrorStatus(err);
  if (status === 413) return `La imagen es demasiado grande: el máximo es ${maxMb} MB`;
  if (status === 503)
    return `La subida de ${noun} no está disponible en este momento. Probá más tarde.`;
  if (status === 401) return "Tu sesión venció: volvé a iniciar sesión";
  if (
    status === undefined ||
    status === 400 ||
    status === 403 ||
    status === 404 ||
    status === 409
  ) {
    return getErrorMessage(err); // sin conexión o el mensaje del back
  }
  return fallback;
};
