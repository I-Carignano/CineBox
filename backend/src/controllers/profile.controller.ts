// Controller del perfil del usuario logueado (/api/perfil):
//   - Agregar email y contraseña a una cuenta que se creó con GitHub o Google (así después puede entrar también
//     con email y contraseña).
//   - Foto de perfil (F7, DF38): subirla a R2 y guardar su URL en user.image, o quitarla (vuelve la inicial).
import { Request, Response } from "express";
import { fromNodeHeaders } from "better-auth/node";
import { auth } from "../lib/auth.js";
import { sendError } from "../lib/http-errors.js";
import { r2Enabled } from "../lib/r2.js";
import { detectImageType, IMAGE_TYPE_MESSAGE } from "../lib/image.js";
import { SetPasswordInput } from "../schemas/profile.schema.js";
import { deleteAvatarObject, ownAvatarKey, uploadAvatar } from "../services/avatar.service.js";
import { getProfileCounts, levelFor } from "../services/profile.service.js";

// POST /api/perfil/contrasena: authMiddleware ya garantiza la sesión y validateBody el formato.
export async function setPassword(
  req: Request<{}, {}, SetPasswordInput>,
  res: Response,
): Promise<void> {
  // Better Auth identifica al usuario por la cookie de sesión, así que se le pasan los mismos headers.
  const headers = fromNodeHeaders(req.headers);

  // "credential" es la cuenta de email y contraseña de Better Auth. Si ya existe, no se pisa (para cambiarla
  // habría que pedir la contraseña actual, y eso no es parte de este flujo).
  const accounts = await auth.api.listUserAccounts({ headers });
  if (accounts.some((account) => account.providerId === "credential")) {
    sendError(res, 400, "Tu cuenta ya tiene email y contraseña");
    return;
  }

  await auth.api.setPassword({ body: { newPassword: req.body.newPassword }, headers });
  res.status(204).send();
}

// ---- Foto de perfil ----

type StoredUser = Record<string, unknown> & { id: string; image?: string | null };

// Lo que se devuelve del usuario: los mismos campos que get-session (definición User de Swagger).
const USER_FIELDS = [
  "id",
  "email",
  "emailVerified",
  "name",
  "username",
  "firstName",
  "lastName",
  "image",
  "role",
  "banned",
  "banReason",
  "banExpires",
  "createdAt",
  "updatedAt",
] as const;

const toUserView = (user: StoredUser): Record<string, unknown> =>
  Object.fromEntries(USER_FIELDS.map((field) => [field, user[field] ?? null]));

// El usuario fresco de la base (la foto anterior puede haber cambiado desde que se leyó la sesión).
async function findUser(userId: string): Promise<StoredUser | null> {
  const { internalAdapter } = await auth.$context;
  return (await internalAdapter.findUserById(userId)) as StoredUser | null;
}

async function setUserImage(userId: string, image: string | null): Promise<StoredUser> {
  const { internalAdapter } = await auth.$context;
  return (await internalAdapter.updateUser(userId, { image })) as StoredUser;
}

// Borrar de R2 es "mejor esfuerzo": si falla, el usuario ya tiene su foto nueva (o ninguna) y el archivo viejo
// queda huérfano; se loguea y se limpia cuando se elimine el usuario (borra todo su prefijo).
async function deleteQuietly(key: string): Promise<void> {
  try {
    await deleteAvatarObject(key);
  } catch (error) {
    console.error("[avatar] no se pudo borrar de R2 la foto anterior:", error);
  }
}

// POST /api/perfil/avatar (multipart, campo "avatar"): requireR2 y uploadAvatarFile ya validaron R2, tamaño y tipo
// declarado. Acá: tipo real por los primeros bytes, subida a R2, URL nueva en user.image y borrado de la anterior
// si era nuestra (una foto de Google o GitHub no se toca).
export async function uploadMyAvatar(req: Request, res: Response): Promise<void> {
  const file = req.file;
  if (!file) {
    sendError(res, 400, 'Falta la imagen: mandala en el campo "avatar" (multipart/form-data)');
    return;
  }
  const type = detectImageType(file.buffer);
  if (!type) {
    sendError(res, 400, IMAGE_TYPE_MESSAGE);
    return;
  }

  const userId = req.user!.id;
  const before = await findUser(userId);
  if (!before) {
    sendError(res, 404, "Usuario no encontrado");
    return;
  }

  const { key, url } = await uploadAvatar(userId, file.buffer, type);
  let updated: StoredUser;
  try {
    updated = await setUserImage(userId, url);
  } catch (error) {
    // Si no se pudo guardar la URL, el archivo recién subido no lo usa nadie: se borra.
    await deleteQuietly(key);
    throw error;
  }

  const previousKey = ownAvatarKey(userId, before.image);
  if (previousKey && previousKey !== key) await deleteQuietly(previousKey);

  res.json(toUserView(updated));
}

// DELETE /api/perfil/avatar: image = null (el front vuelve a mostrar la inicial) y, si la foto era nuestra, se
// borra de R2. Sin foto, no hace nada (204 igual). Funciona aunque R2 no esté configurado: en ese caso solo se
// saca la URL (no se puede saber si era nuestra ni borrarla).
export async function deleteMyAvatar(req: Request, res: Response): Promise<void> {
  const userId = req.user!.id;
  const user = await findUser(userId);
  if (!user) {
    sendError(res, 404, "Usuario no encontrado");
    return;
  }
  if (!user.image) {
    res.status(204).send();
    return;
  }

  const key = r2Enabled ? ownAvatarKey(userId, user.image) : null;
  // Primero la base: así la URL nunca apunta a un archivo que ya no existe.
  await setUserImage(userId, null);
  if (key) await deleteQuietly(key);
  res.status(204).send();
}

// ---- Resumen del perfil (F7, DF41) ----

// GET /api/perfil/resumen: lo que arma el encabezado de /perfil en una sola llamada: desde cuándo es miembro, los
// contadores (títulos vistos, para ver, con me gusta, reseñas y listas) y el nivel, que sale de los títulos vistos.
export async function getMySummary(req: Request, res: Response): Promise<void> {
  const userId = req.user!.id;
  const [counts, user] = await Promise.all([getProfileCounts(userId), findUser(userId)]);
  if (!user) {
    sendError(res, 404, "Usuario no encontrado");
    return;
  }
  const createdAt = user.createdAt;
  res.json({
    memberSince: createdAt instanceof Date ? createdAt.toISOString() : (createdAt ?? null),
    counts,
    level: levelFor(counts.watched),
  });
}
