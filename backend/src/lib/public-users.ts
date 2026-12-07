// Datos públicos de usuarios (nombre, username y foto) para mostrar al autor de una calificación o al dueño de
// una lista, y en la Comunidad (DF72). Nunca el email ni el rol: toPublicUser es el único lugar que arma la salida.
// Los usuarios de Better Auth viven en la colección "user" (sin modelo Mongoose): una sola consulta por página, sin
// importar cuántos ids haya.
import mongoose, { Types } from "mongoose";

export interface PublicUser {
  id: string;
  name: string | null;
  username: string | null;
  image: string | null;
}

interface UserDoc {
  _id: Types.ObjectId | string;
  name?: string | null;
  username?: string | null;
  image?: string | null;
}

// Si el usuario se eliminó, sale con los datos vacíos (el front muestra "Usuario eliminado").
export const emptyUser = (id: string): PublicUser => ({
  id,
  name: null,
  username: null,
  image: null,
});

// LA función de "usuario público" (DF72): de un documento de la colección "user" deja SOLO estos cuatro campos. Nada
// más sale nunca de acá: ni email, ni rol, ni sesiones. La usan las calificaciones, las listas y la Comunidad.
export const toPublicUser = (user: UserDoc): PublicUser => ({
  id: String(user._id),
  name: user.name ?? null,
  username: user.username ?? null,
  image: user.image ?? null,
});

// Un usuario de la colección con lo que hace falta para decidir si se muestra (createdAt es la fecha de alta).
export interface FoundUser {
  user: PublicUser;
  createdAt: Date | null;
}

interface FindOptions {
  // Solo usuarios que están (no eliminados) y no dados de baja (ban). Un ban con fecha vencida ya no cuenta, igual
  // que en Better Auth. Es lo que usa la Comunidad (DF72); lo demás sigue mostrando "Usuario eliminado" (DF36).
  activeOnly?: boolean;
}

async function findUserDocs(ids: string[], { activeOnly = false }: FindOptions) {
  const unique = [...new Set(ids)];
  // Better Auth puede guardar el _id como ObjectId o como string: se buscan las dos formas.
  const lookupIds = unique.flatMap((id) =>
    Types.ObjectId.isValid(id) ? [id, new Types.ObjectId(id)] : [id],
  );
  if (unique.length === 0) return [];
  const filter: Record<string, unknown> = { _id: { $in: lookupIds } };
  if (activeOnly) {
    filter.$or = [{ banned: { $ne: true } }, { banExpires: { $lte: new Date() } }];
  }
  return mongoose.connection
    .collection<UserDoc & { createdAt?: Date }>("user")
    .find(filter, { projection: { name: 1, username: 1, image: 1, createdAt: 1 } })
    .toArray();
}

export async function findPublicUsers(
  ids: string[],
  options: FindOptions = {},
): Promise<Map<string, PublicUser>> {
  const users = await findUserDocs(ids, options);
  return new Map(users.map((user) => [String(user._id), toPublicUser(user)]));
}

// Un usuario público con su fecha de alta, o null si no existe, se eliminó o está dado de baja (perfil de la Comunidad).
export async function findActivePublicUser(id: string): Promise<FoundUser | null> {
  const [found] = await findUserDocs([id], { activeOnly: true });
  return found ? { user: toPublicUser(found), createdAt: found.createdAt ?? null } : null;
}
