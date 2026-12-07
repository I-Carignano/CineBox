// Archivos de la foto de perfil en R2 (F7, DF38). Sin Better Auth acá: el controller lee y actualiza el usuario;
// este service solo valida la imagen, la sube y borra las que son nuestras.
// Clave de cada foto: avatars/<userId>/<uuid>.<ext>. El uuid cambia en cada subida (la URL nueva no queda vieja
// en ninguna caché) y el prefijo con el userId sirve para saber si una URL es nuestra y de ese usuario.
import { randomUUID } from "node:crypto";
import { ImageType } from "../lib/image.js";
import {
  deleteObject,
  deletePrefix,
  keyFromPublicUrl,
  publicUrlFor,
  putObject,
  r2Enabled,
} from "../lib/r2.js";

export const AVATAR_MAX_BYTES = 2 * 1024 * 1024; // 2 MB

const avatarPrefix = (userId: string): string => `avatars/${userId}/`;

// Sube la foto y devuelve su URL pública (lo único que se guarda en Mongo).
export async function uploadAvatar(
  userId: string,
  buffer: Buffer,
  type: ImageType,
): Promise<{ key: string; url: string }> {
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
