// Avatar con menú desplegable del header de escritorio (DF69), cada ítem con ícono y en este orden: Mi perfil, Mis listas,
// Administración (solo admin y superadmin: es el acceso al panel), Cambiar cuenta y Cerrar sesión. Comunidad, Modo
// deslizar y ¿Qué veo hoy? no están acá: Comunidad y ¿Qué veo hoy? son links de la barra y Deslizar se abre desde el inicio.
// Patrón "disclosure" (botón con aria-expanded + panel de links): se recorre con Tab y cierra con Escape
// (devuelve el foco al avatar), con clic afuera y al elegir una opción.
import { useEffect, useId, useRef, useState } from "react";
import { Link } from "react-router";
import { isAdminRole } from "../lib/roles";
import { Avatar } from "./ui/Avatar";
import {
  ChevronDownIcon,
  ListIcon,
  LogoutIcon,
  ShieldIcon,
  SwitchIcon,
  UserIcon,
} from "./ui/icons";

interface UserMenuProps {
  user: {
    name: string;
    email?: string | null;
    image?: string | null;
    role?: string | null;
    username?: string | null;
  };
  onLogout: () => void;
  onSwitchAccount: () => void;
}

const itemClass =
  "flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[15px] transition hover:bg-surface-2";

export const UserMenu = ({ user, onLogout, onSwitchAccount }: UserMenuProps) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  // Mientras está abierto: Escape y clic afuera lo cierran.
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    const handlePointerDown = (event: PointerEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("pointerdown", handlePointerDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("pointerdown", handlePointerDown);
    };
  }, [open]);

  const close = () => setOpen(false);

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((value) => !value)}
        className="flex items-center gap-0.5 rounded-full p-0.5 transition hover:bg-surface-2"
      >
        <Avatar name={user.name} email={user.email} image={user.image} />
        <span className="sr-only">Menú de {user.name}</span>
        <ChevronDownIcon className="hidden size-4 text-muted sm:block" />
      </button>

      {open && (
        <div
          id={menuId}
          className="absolute right-0 z-40 mt-2 w-56 rounded-xl border border-border bg-surface p-1 shadow-lg"
        >
          <div className="flex items-center gap-2 border-b border-border px-3 py-2">
            <Avatar name={user.name} email={user.email} image={user.image} size="sm" />
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{user.name}</p>
              {user.username && <p className="truncate text-xs text-muted">@{user.username}</p>}
            </div>
          </div>
          <ul className="pt-1">
            <li>
              <Link to="/perfil" onClick={close} className={itemClass}>
                <UserIcon className="size-4.5" />
                Mi perfil
              </Link>
            </li>
            <li>
              <Link to="/perfil?actividad=listas" onClick={close} className={itemClass}>
                <ListIcon className="size-4.5" />
                Mis listas
              </Link>
            </li>
            {isAdminRole(user.role) && (
              <li>
                <Link to="/admin" onClick={close} className={itemClass}>
                  <ShieldIcon className="size-4.5" />
                  Administración
                </Link>
              </li>
            )}
            <li>
              <button
                type="button"
                onClick={() => {
                  close();
                  onSwitchAccount();
                }}
                className={itemClass}
              >
                <SwitchIcon className="size-4.5" />
                Cambiar cuenta
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => {
                  close();
                  onLogout();
                }}
                className={`${itemClass} text-red-300`}
              >
                <LogoutIcon className="size-4.5" />
                Cerrar sesión
              </button>
            </li>
          </ul>
        </div>
      )}
    </div>
  );
};
