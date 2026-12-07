// Menú del perfil (F7, DF41, DF69): hoja que sube desde abajo en el celular (caja centrada en pantallas grandes), con
// una opción por línea y su ícono. En escritorio tiene solo lo propio del perfil: Editar perfil y Mis sesiones (lo
// demás está en el avatar de la barra). En el celular, donde no hay avatar, suma la insignia de nivel arriba y Cambiar
// cuenta y Cerrar sesión (`mobileOnly` = `lg:hidden`). Sin Comunidad ni Administración: son íconos de la barra de
// arriba. Se abre con el botón de las tres rayas del encabezado del perfil. Cada opción avisa al padre, que cierra
// el menú y abre lo que corresponda.
import type { ReactNode } from "react";
import { LevelBadge } from "./LevelBadge";
import { Modal } from "./Modal";
import { LogoutIcon, MonitorIcon, PencilIcon, SwitchIcon } from "./ui/icons";

interface ProfileMenuProps {
  onClose: () => void;
  onEdit: () => void;
  onSessions: () => void;
  onSwitchAccount: () => void;
  onLogout: () => void;
}

const itemClass =
  "flex w-full items-center gap-4 rounded-xl px-4 py-3.5 text-left text-base transition hover:bg-surface-2";

export const ProfileMenu = ({
  onClose,
  onEdit,
  onSessions,
  onSwitchAccount,
  onLogout,
}: ProfileMenuProps) => {
  const items: {
    label: string;
    icon: ReactNode;
    onClick: () => void;
    danger?: boolean;
    mobileOnly?: boolean;
  }[] = [
    { label: "Editar perfil", icon: <PencilIcon className="size-6" />, onClick: onEdit },
    { label: "Mis sesiones", icon: <MonitorIcon className="size-6" />, onClick: onSessions },
    {
      label: "Cambiar cuenta",
      icon: <SwitchIcon className="size-6" />,
      onClick: onSwitchAccount,
      mobileOnly: true,
    },
    {
      label: "Cerrar sesión",
      icon: <LogoutIcon className="size-6" />,
      onClick: onLogout,
      danger: true,
      mobileOnly: true,
    },
  ];

  return (
    <Modal title="Menú del perfil" variant="sheet" onClose={onClose}>
      <LevelBadge className="mx-4 mb-2 lg:hidden" />
      <ul>
        {items.map(({ label, icon, onClick, danger, mobileOnly }) => (
          <li key={label} className={mobileOnly ? "lg:hidden" : undefined}>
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
