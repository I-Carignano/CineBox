// Menú del perfil (F7, DF41): hoja que sube desde abajo en el celular (caja centrada en pantallas grandes) con
// Editar perfil, Mis sesiones, Mis listas y Cerrar sesión. Se abre con el botón de las tres rayas del encabezado.
// Cada opción avisa al padre, que cierra el menú y abre lo que corresponda.
import type { ReactNode } from "react";
import { Modal } from "./Modal";
import { ListIcon, LogoutIcon, MonitorIcon, PencilIcon } from "./ui/icons";

interface ProfileMenuProps {
  onClose: () => void;
  onEdit: () => void;
  onSessions: () => void;
  onLists: () => void;
  onLogout: () => void;
}

const itemClass =
  "flex w-full items-center gap-4 rounded-xl px-4 py-3.5 text-left text-base transition hover:bg-surface-2";

export const ProfileMenu = ({
  onClose,
  onEdit,
  onSessions,
  onLists,
  onLogout,
}: ProfileMenuProps) => {
  const items: { label: string; icon: ReactNode; onClick: () => void; danger?: boolean }[] = [
    { label: "Editar perfil", icon: <PencilIcon className="size-6" />, onClick: onEdit },
    { label: "Mis sesiones", icon: <MonitorIcon className="size-6" />, onClick: onSessions },
    { label: "Mis listas", icon: <ListIcon className="size-6" />, onClick: onLists },
    {
      label: "Cerrar sesión",
      icon: <LogoutIcon className="size-6" />,
      onClick: onLogout,
      danger: true,
    },
  ];

  return (
    <Modal title="Menú del perfil" variant="sheet" onClose={onClose}>
      <ul>
        {items.map(({ label, icon, onClick, danger }) => (
          <li key={label}>
            <button
              type="button"
              onClick={onClick}
              className={`${itemClass} ${danger ? "text-red-300" : ""}`}
            >
              {icon}
              {label}
            </button>
          </li>
        ))}
      </ul>
    </Modal>
  );
};
