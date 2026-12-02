// "Editar perfil" del menú de /perfil (F7, DF41): los datos de la cuenta y las cuentas vinculadas, que antes estaban
// sueltos en la página. Usuario y nombre se editan con el lápiz (ProfileEditModal, encima de este); el email y el rol
// son de solo lectura. Abajo, las cuentas vinculadas (GitHub, Google, email y contraseña).
import { useState } from "react";
import { roleLabel } from "../lib/roles";
import { LinkedAccounts } from "./LinkedAccounts";
import { Modal } from "./Modal";
import { PencilButton } from "./PencilButton";
import { ProfileEditModal } from "./ProfileEditModal";
import { Button } from "./ui/Button";

interface EditProfileModalProps {
  user: { username?: string | null; name: string; email: string; role?: string | null };
  firstName: string;
  lastName: string;
  onClose: () => void;
}

export const EditProfileModal = ({ user, firstName, lastName, onClose }: EditProfileModalProps) => {
  // Qué modal de edición está abierto (null = ninguno).
  const [editing, setEditing] = useState<"username" | "name" | null>(null);

  return (
    <Modal title="Editar perfil" onClose={onClose}>
      <div className="flex flex-col gap-5">
        <dl className="grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-2 text-sm">
          <dt className="text-muted">Usuario</dt>
          <dd className="flex min-w-0 items-center gap-1">
            <span className="truncate">{user.username ? `@${user.username}` : "—"}</span>
            <PencilButton label="Editar nombre de usuario" onClick={() => setEditing("username")} />
          </dd>
          <dt className="text-muted">Nombre</dt>
          <dd className="flex min-w-0 items-center gap-1">
            <span className="truncate">{`${firstName} ${lastName}`.trim() || user.name}</span>
            <PencilButton label="Editar nombre" onClick={() => setEditing("name")} />
          </dd>
          <dt className="text-muted">Email</dt>
          <dd className="min-w-0 break-words">{user.email}</dd>
          <dt className="text-muted">Rol</dt>
          <dd>
            <span className="inline-block rounded bg-gold-soft px-2 py-0.5 text-xs font-medium text-gold">
              {roleLabel(user.role)}
            </span>
          </dd>
        </dl>

        <div className="border-t border-border pt-4">
          <LinkedAccounts />
        </div>

        <div className="flex justify-end">
          <Button variant="secondary" onClick={onClose}>
            Cerrar
          </Button>
        </div>
      </div>

      {editing && (
        <ProfileEditModal
          field={editing}
          initial={{ username: user.username ?? "", firstName, lastName }}
          onClose={() => setEditing(null)}
        />
      )}
    </Modal>
  );
};
