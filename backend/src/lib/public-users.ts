// Datos públicos de usuarios (nombre, username y foto) para mostrar al autor de una calificación o al dueño de
// una lista. Nunca el email ni el rol. Los usuarios de Better Auth viven en la colección "user" (sin modelo
// Mongoose): una sola consulta por página, sin importar cuántos ids haya.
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

export async function findPublicUsers(ids: string[]): Promise<Map<string, PublicUser>> {
  const unique = [...new Set(ids)];
  // Better Auth puede guardar el _id como ObjectId o como string: se buscan las dos formas.
  const lookupIds = unique.flatMap((id) =>
    Types.ObjectId.isValid(id) ? [id, new Types.ObjectId(id)] : [id],
  );
  const users = unique.length
    ? await mongoose.connection
        .collection<UserDoc>("user")
        .find({ _id: { $in: lookupIds } }, { projection: { name: 1, username: 1, image: 1 } })
        .toArray()
    : [];
  return new Map(
    users.map((user) => [
      String(user._id),
      {
        id: String(user._id),
        name: user.name ?? null,
        username: user.username ?? null,
        image: user.image ?? null,
      },
    ]),
  );
}
