// Controller de sesiones = capa HTTP: lee req, decide permisos y traduce el resultado del service a status + JSON.
// authMiddleware ya garantiza la sesión (401 sin ella) y deja req.user y req.sessionId.
//   - Las propias (/api/sesiones): cualquier rol.
//   - Las de otro usuario (/api/sesiones/usuario/:userId): solo admin y superadmin (la ruta da 403 a un user). Un
//     admin solo sobre usuarios con rol "user" (o sobre sí mismo); el superadmin, sobre todos (DF17).
import { Request, Response } from "express";
import * as sessionsService from "../services/sessions.service.js";
import { sendError } from "../lib/http-errors.js";

const CURRENT_SESSION_MESSAGE = "Es tu sesión actual: para cerrarla usá Cerrar sesión";

// Usuario cuyas sesiones se quieren gestionar: 404 si no existe; 403 si quien pide es admin y el usuario es admin
// o superadmin. Devuelve su id, o null si ya respondió.
async function findManageableOrReply(
  req: Request<{ userId: string }>,
  res: Response,
): Promise<string | null> {
  const owner = await sessionsService.findSessionOwner(req.params.userId);
  if (!owner) {
    sendError(res, 404, "Usuario no encontrado");
    return null;
  }
  const caller = req.user!;
  if (caller.role === "admin" && owner.id !== caller.id && owner.role !== "user") {
    sendError(res, 403, "Un administrador solo puede gestionar usuarios con rol usuario");
    return null;
  }
  return owner.id;
}

// ---- Las propias ----

// GET /api/sesiones: las sesiones activas del usuario, con la actual marcada.
export async function listMySessions(req: Request, res: Response): Promise<void> {
  res.status(200).json({ data: await sessionsService.listSessions(req.user!.id, req.sessionId) });
}

// DELETE /api/sesiones/:id: cierra otra sesión propia. 404 si no existe, venció o es de otro usuario (no se
// revela cuál); 400 si es la actual.
export async function revokeMySession(req: Request<{ id: string }>, res: Response): Promise<void> {
  const result = await sessionsService.revokeSession(req.user!.id, req.params.id, req.sessionId);
  if (result === "not_found") {
    sendError(res, 404, "Sesión no encontrada");
    return;
  }
  if (result === "current") {
    sendError(res, 400, CURRENT_SESSION_MESSAGE);
    return;
  }
  res.status(204).send();
}

// DELETE /api/sesiones/otras: cierra todas menos la actual. 200 con cuántas cerró (0 si no había otras).
export async function revokeMyOtherSessions(req: Request, res: Response): Promise<void> {
  res
    .status(200)
    .json({ revoked: await sessionsService.revokeOtherSessions(req.user!.id, req.sessionId) });
}

// ---- Las de otro usuario (admin y superadmin) ----

// GET /api/sesiones/usuario/:userId: mismo formato que las propias (current solo es true si mira las suyas).
export async function listUserSessions(
  req: Request<{ userId: string }>,
  res: Response,
): Promise<void> {
  const userId = await findManageableOrReply(req, res);
  if (!userId) return;
  res.status(200).json({ data: await sessionsService.listSessions(userId, req.sessionId) });
}

// DELETE /api/sesiones/usuario/:userId/:sessionId: cierra una sesión de ese usuario.
export async function revokeUserSession(
  req: Request<{ userId: string; sessionId: string }>,
  res: Response,
): Promise<void> {
  const userId = await findManageableOrReply(req, res);
  if (!userId) return;
  const result = await sessionsService.revokeSession(userId, req.params.sessionId, req.sessionId);
  if (result === "not_found") {
    sendError(res, 404, "Sesión no encontrada");
    return;
  }
  if (result === "current") {
    sendError(res, 400, CURRENT_SESSION_MESSAGE);
    return;
  }
  res.status(204).send();
}

// DELETE /api/sesiones/usuario/:userId: cierra todas las de ese usuario (si es uno mismo, menos la actual).
export async function revokeAllUserSessions(
  req: Request<{ userId: string }>,
  res: Response,
): Promise<void> {
  const userId = await findManageableOrReply(req, res);
  if (!userId) return;
  res
    .status(200)
    .json({ revoked: await sessionsService.revokeOtherSessions(userId, req.sessionId) });
}
