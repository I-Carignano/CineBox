// Capa de servicio de las sesiones (/api/sesiones): las propias y, para el admin, las de otro usuario. Las sesiones
// son de Better Auth (colección "session"): se leen y se borran con su internalAdapter, sin modelo de Mongoose.
// Por qué no los endpoints de Better Auth (list-sessions, admin/list-user-sessions, revoke-session...): devuelven o
// piden el TOKEN de cada sesión, y list-sessions además exige una sesión "fresca" (menos de 24 h; si no, 403).
// Acá se identifican por id y el token nunca sale del servidor (DF37); los de Better Auth quedan bloqueados en el
// hook user-management-guard.
import { auth } from "../lib/auth.js";
import { describeUserAgent, DeviceInfo } from "../lib/user-agent.js";

// Lo que se ve de cada sesión: sin token ni userId.
export interface SessionView extends DeviceInfo {
  id: string;
  current: boolean; // la sesión con la que se hizo este pedido
  userAgent: string | null;
  ipAddress: string | null; // puede faltar (detrás de los proxies de Render, Better Auth no siempre la sabe)
  createdAt: Date; // cuándo se inició
  updatedAt: Date; // última renovación de la sesión (Better Auth la renueva como mucho una vez por día)
  expiresAt: Date;
}

interface StoredSession {
  id: string;
  token: string;
  userAgent?: string | null;
  ipAddress?: string | null;
  createdAt: Date;
  updatedAt: Date;
  expiresAt: Date;
}

export interface SessionOwner {
  id: string;
  role: string;
}

// Solo las que no vencieron: una vencida no se muestra, no se cuenta y no se puede "cerrar" (404).
async function activeSessions(userId: string): Promise<StoredSession[]> {
  const { internalAdapter } = await auth.$context;
  const now = Date.now();
  const sessions = await internalAdapter.listSessions(userId, { onlyActiveSessions: true });
  return sessions.filter((session) => new Date(session.expiresAt).getTime() > now);
}

const toView = (session: StoredSession, currentId: string | undefined): SessionView => ({
  id: session.id,
  current: session.id === currentId,
  ...describeUserAgent(session.userAgent),
  userAgent: session.userAgent ?? null,
  ipAddress: session.ipAddress ?? null,
  createdAt: session.createdAt,
  updatedAt: session.updatedAt,
  expiresAt: session.expiresAt,
});

// El usuario dueño de las sesiones (para las reglas del admin). null si no existe. Sin rol = "user".
export async function findSessionOwner(userId: string): Promise<SessionOwner | null> {
  const { internalAdapter } = await auth.$context;
  const user = (await internalAdapter.findUserById(userId)) as {
    id: string;
    role?: string | null;
  } | null;
  return user ? { id: user.id, role: user.role ?? "user" } : null;
}

// Las sesiones activas de un usuario. currentId = la sesión de quien pide (solo coincide si mira las suyas).
// La actual primero; después, de la más reciente a la más vieja.
export async function listSessions(
  userId: string,
  currentId: string | undefined,
): Promise<SessionView[]> {
  const sessions = (await activeSessions(userId)).map((session) => toView(session, currentId));
  return sessions.sort(
    (a, b) =>
      Number(b.current) - Number(a.current) ||
      new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
  );
}

export type RevokeResult = "revoked" | "not_found" | "current";

// Cierra UNA sesión de ese usuario (por id). La actual de quien pide no: para eso está "Cerrar sesión" (sign-out
// borra también la cookie).
export async function revokeSession(
  userId: string,
  sessionId: string,
  currentId: string | undefined,
): Promise<RevokeResult> {
  const session = (await activeSessions(userId)).find((item) => item.id === sessionId);
  if (!session) return "not_found";
  if (session.id === currentId) return "current";

  const { internalAdapter } = await auth.$context;
  await internalAdapter.deleteSession(session.token);
  return "revoked";
}

// Cierra todas las de ese usuario menos la actual de quien pide (si son las propias). Devuelve cuántas cerró.
export async function revokeOtherSessions(
  userId: string,
  currentId: string | undefined,
): Promise<number> {
  const others = (await activeSessions(userId)).filter((session) => session.id !== currentId);
  const { internalAdapter } = await auth.$context;
  await Promise.all(others.map((session) => internalAdapter.deleteSession(session.token)));
  return others.length;
}
