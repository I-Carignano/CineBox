// Roles del plugin admin de Better Auth.
export type UserRole = "superadmin" | "admin" | "user";

// Respuesta de GET /api/config: qué login social está habilitado en el backend.
export type AuthProviders = { googleEnabled: boolean };

// Respuesta de POST /api/perfil/avatar (F7): el usuario actualizado. Solo se usa la URL nueva de la foto.
export type AvatarUser = { id: string; image: string | null };
