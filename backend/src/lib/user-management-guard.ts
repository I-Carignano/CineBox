// Hook de Better Auth (hooks.before) que corre antes de los endpoints de gestión de usuarios y agrega dos
// reglas que el control de acceso (lib/permissions.ts) no puede expresar porque dependen del usuario OBJETIVO:
//   1. Nadie puede cambiarse su propio rol (400).
//   2. Un admin solo puede gestionar usuarios con rol "user": si el objetivo es admin o superadmin, 403.
//   3. Un admin solo puede usar set-role para ascender a un "user" a "admin": cualquier otro rol nuevo, 403.
// El superadmin no tiene las reglas 2 y 3. Si no hay sesión o falta el userId, no se hace nada acá: el endpoint
// responde 401 o 400 por su cuenta.
// Además (F6, DF37) BLOQUEA para todos (403) los endpoints de Better Auth que listan sesiones con su token o las
// cierran por token: las sesiones se ven y se cierran solo por /api/sesiones, que nunca devuelve tokens.
// Y (F7, DF38) no deja cambiar la foto (`image`) por update-user ni admin/update-user (400): la foto se sube o se
// quita solo por /api/perfil/avatar, así user.image es siempre una URL nuestra de R2, la de Google/GitHub o null
// (nadie puede poner una URL cualquiera que después vean los demás).
import { APIError, createAuthMiddleware, getSessionFromCtx } from "better-auth/api";

const BLOCKED_SESSION_PATHS = [
  "/list-sessions",
  "/admin/list-user-sessions",
  "/admin/revoke-user-session",
  "/admin/revoke-user-sessions",
];

const MANAGEMENT_PATHS = [
  "/admin/set-role",
  "/admin/ban-user",
  "/admin/unban-user",
  "/admin/remove-user",
];

export const userManagementGuard = createAuthMiddleware(async (ctx) => {
  if (BLOCKED_SESSION_PATHS.includes(ctx.path)) {
    throw APIError.from("FORBIDDEN", {
      code: "USE_SESSIONS_API",
      message: "Las sesiones se gestionan desde /api/sesiones",
    });
  }
  const changesImage =
    (ctx.path === "/update-user" && ctx.body && "image" in ctx.body) ||
    (ctx.path === "/admin/update-user" &&
      ctx.body?.data &&
      typeof ctx.body.data === "object" &&
      "image" in ctx.body.data);
  if (changesImage) {
    throw APIError.from("BAD_REQUEST", {
      code: "USE_AVATAR_API",
      message: "La foto de perfil se cambia desde /api/perfil/avatar",
    });
  }

  if (!MANAGEMENT_PATHS.includes(ctx.path)) return;

  const session = await getSessionFromCtx(ctx);
  const targetId: unknown = ctx.body?.userId;
  if (!session || typeof targetId !== "string") return;

  const caller = session.user;
  const isSelf = targetId === caller.id;

  if (ctx.path === "/admin/set-role" && isSelf) {
    throw APIError.from("BAD_REQUEST", {
      code: "CANNOT_CHANGE_OWN_ROLE",
      message: "No podés cambiarte el rol a vos mismo",
    });
  }

  // Si el admin se apunta a sí mismo, que responda el plugin (400 "no podés darte de baja / eliminarte").
  if (caller.role === "admin" && !isSelf) {
    const target = await ctx.context.internalAdapter.findUserById(targetId);
    const targetRole = (target as { role?: string | null } | null)?.role ?? "user";
    if (target && targetRole !== "user") {
      throw APIError.from("FORBIDDEN", {
        code: "CANNOT_MANAGE_ADMINS",
        message: "Un administrador solo puede gestionar usuarios con rol usuario",
      });
    }

    // Regla 3: el único cambio de rol permitido al admin es user -> admin. El body puede traer un string o un array.
    if (ctx.path === "/admin/set-role" && ctx.body?.role !== "admin") {
      throw APIError.from("FORBIDDEN", {
        code: "ADMIN_CAN_ONLY_PROMOTE_TO_ADMIN",
        message: "Un administrador solo puede ascender usuarios a administrador",
      });
    }
  }
});
