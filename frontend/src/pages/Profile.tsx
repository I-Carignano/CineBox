// Ruta privada "/perfil": cualquier usuario logueado (ProtectedRoute garantiza que hay sesión).
// Arriba, la foto (F7, DF38): botón de cámara para subirla o cambiarla y "Quitar foto" (AvatarUploader).
// Datos en modo lectura: el lápiz de "Usuario" y el de "Nombre" abren un modal para editarlos. Email y rol
// son solo lectura. Abajo, las cuentas vinculadas. También muestra el aviso "sin permisos" (si lo mandaron
// desde /admin) y los errores de vinculación (Better Auth vuelve acá con ?error=<código>).
// Después, "Mis sesiones" (F6): los dispositivos con sesión abierta, para cerrar los que no reconoce.
// Abajo de todo, "Mi actividad" (F4): lo que vio, le gustó, quiere ver y sus reseñas.
import { useState } from "react";
import { useLocation } from "react-router";
import { AvatarUploader } from "../components/AvatarUploader";
import { LinkedAccounts } from "../components/LinkedAccounts";
import { MyActivity } from "../components/MyActivity";
import { PencilButton } from "../components/PencilButton";
import { ProfileEditModal } from "../components/ProfileEditModal";
import { SessionManager } from "../components/SessionManager";
import { useSession } from "../lib/auth-client";
import { getFirstAndLastName } from "../lib/names";
import { roleLabel } from "../lib/roles";

// Códigos que Better Auth manda en /perfil?error=<código> cuando falla la vinculación de una cuenta.
const LINK_ERRORS: Record<string, string> = {
  account_already_linked_to_different_user: "Esa cuenta ya está vinculada a otro usuario.",
};

export const Profile = () => {
  const { data: session } = useSession();
  const location = useLocation();
  const forbidden = (location.state as { forbidden?: boolean } | null)?.forbidden;
  const linkError = new URLSearchParams(location.search).get("error");
  // Qué modal de edición está abierto (null = ninguno).
  const [editing, setEditing] = useState<"username" | "name" | null>(null);

  if (!session) return null;
  const { user } = session;
  const { firstName, lastName } = getFirstAndLastName(user);

  return (
    <section className="flex flex-col gap-4">
      {forbidden && (
        <p role="alert" className="rounded border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-300">
          No tenés permisos para entrar a esa sección.
        </p>
      )}
      {linkError && (
        <p role="alert" className="rounded border border-danger/40 bg-danger/10 p-3 text-sm text-red-300">
          {LINK_ERRORS[linkError] ?? "No se pudo vincular la cuenta. Probá de nuevo."}
        </p>
      )}

      <div className="flex flex-col gap-6 rounded-xl border border-border bg-surface p-6 shadow-sm">
        <div>
          <AvatarUploader name={user.name} email={user.email} image={user.image}>
            <h2 className="text-xl font-semibold">Mi perfil</h2>
          </AvatarUploader>
          <dl className="mt-3 grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-2 text-sm">
            <dt className="text-muted">Usuario</dt>
            <dd className="flex items-center gap-1">
              {user.username ? `@${user.username}` : "—"}
              <PencilButton
                label="Editar nombre de usuario"
                onClick={() => setEditing("username")}
              />
            </dd>
            <dt className="text-muted">Nombre</dt>
            <dd className="flex items-center gap-1">
              {`${firstName} ${lastName}`.trim() || user.name}
              <PencilButton label="Editar nombre" onClick={() => setEditing("name")} />
            </dd>
            <dt className="text-muted">Email</dt>
            <dd>{user.email}</dd>
            <dt className="text-muted">Rol</dt>
            <dd>
              <span className="inline-block rounded bg-gold-soft px-2 py-0.5 text-xs font-medium text-gold">
                {roleLabel(user.role)}
              </span>
            </dd>
          </dl>
        </div>

        <LinkedAccounts />
      </div>

      <section
        aria-labelledby="mis-sesiones"
        className="flex flex-col gap-4 rounded-xl border border-border bg-surface p-4 shadow-sm sm:p-6"
      >
        <div>
          <h2 id="mis-sesiones" className="text-xl font-semibold">
            Mis sesiones
          </h2>
          <p className="mt-1 text-sm text-muted">
            Los dispositivos donde tenés CineBox abierto. Si no reconocés alguno, cerralo.
          </p>
        </div>
        <SessionManager />
      </section>

      <MyActivity userId={user.id} />

      {editing && (
        <ProfileEditModal
          field={editing}
          initial={{ username: user.username ?? "", firstName, lastName }}
          onClose={() => setEditing(null)}
        />
      )}
    </section>
  );
};
