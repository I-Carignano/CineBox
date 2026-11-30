// Archivos de la foto de perfil en R2 (F7, DF38). Sin Better Auth acá: el controller lee y actualiza el usuario;
// este service solo valida la imagen, la sube y borra las que son nuestras.
// Clave de cada foto: avatars/<userId>/<uuid>.<ext>. El uuid cambia en cada subida (la URL nueva no queda vieja
// en ninguna caché) y el prefijo con el userId sirve para saber si una URL es nuestra y de ese usuario.
import { randomUUID } from "node:crypto";
import { deleteObject, deletePrefix, keyFromPublicUrl, publicUrlFor, putObject, r2Enabled } from "../lib/r2.js";

export const AVATAR_MAX_BYTES = 2 * 1024 * 1024; // 2 MB
export const AVATAR_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"];

interface ImageType {
  mime: string;
  ext: string;
}

// El tipo se decide por los primeros bytes del archivo, no por lo que diga el navegador (el mimetype y la
// extensión se pueden falsear). null = no es JPG, PNG ni WEBP.
export function detectImageType(buffer: Buffer): ImageType | null {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { mime: "image/jpeg", ext: "jpg" };
  }
  if (buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return { mime: "image/png", ext: "png" };
  }
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return { mime: "image/webp", ext: "webp" };
  }
  return null;
}

const avatarPrefix = (userId: string): string => `avatars/${userId}/`;

// Sube la foto y devuelve su URL pública (lo único que se guarda en Mongo).
export async function uploadAvatar(userId: string, buffer: Buffer, type: ImageType): Promise<{ key: string; url: string }> {
  const key = `${avatarPrefix(userId)}${randomUUID()}.${type.ext}`;
  await putObject(key, buffer, type.mime);
  return { key, url: publicUrlFor(key) };
}

// Clave en R2 de la foto actual del usuario, si es nuestra. Una de Google o GitHub da null: no se borra.
export const ownAvatarKey = (userId: string, imageUrl: string | null | undefined): string | null =>
  keyFromPublicUrl(imageUrl, avatarPrefix(userId));

export async function deleteAvatarObject(key: string): Promise<void> {
  await deleteObject(key);
}

// Usuario eliminado (DF36 + DF38): borra todas sus fotos de R2. Sin R2 configurado no hay nada que borrar.
export async function deleteAvatarsOf(userId: string): Promise<number> {
  if (!r2Enabled) return 0;
  return deletePrefix(avatarPrefix(userId));
}
