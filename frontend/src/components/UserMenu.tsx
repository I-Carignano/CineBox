// Avatar con menú desplegable del header: Perfil, Modo deslizar (DF52), ¿Qué veo hoy? (DF55), Admin (solo admin y
// superadmin) y Cerrar sesión. Por debajo de 1024 px suma Descubrir y Comunidad, que ahí no entran ni en el header
// ni en la barra inferior (DF34).
// Patrón "disclosure" (botón con aria-expanded + panel de links): se recorre con Tab y cierra con Escape
// (devuelve el foco al avatar), con clic afuera y al elegir una opción.
import { useEffect, useId, useRef, useState } from "react";
import { Link } from "react-router";
import { SECONDARY_NAV } from "../lib/nav";
import { isAdminRole } from "../lib/roles";
import { Avatar } from "./ui/Avatar";
import { ChevronDownIcon } from "./ui/icons";

interface UserMenuProps {
  user: {
    name: string;
    email?: string | null;
    image?: string | null;
    role?: string | null;
    username?: string | null;
  };
  onLogout: () => void;
}

const itemClass =
  "block w-full rounded-lg px-3 py-2 text-left text-sm transition hover:bg-surface-2";

export const UserMenu = ({ user, onLogout }: UserMenuProps) => {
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
        className="flex items-center gap-1 rounded-full p-0.5 transition hover:bg-surface-2"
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
                Perfil
              </Link>
            </li>
            {/* En todos los anchos: no entra en el header ni en la barra inferior. */}
            <li>
              <Link to="/deslizar" onClick={close} className={itemClass}>
                Modo deslizar
              </Link>
            </li>
            {SECONDARY_NAV.map(({ to, label }) => (
              // ¿Qué veo hoy? queda en todos los anchos, como Modo deslizar (DF55).
              <li key={to} className={to === "/que-veo-hoy" ? undefined : "lg:hidden"}>
                <Link to={to} onClick={close} className={itemClass}>
                  {label}
                </Link>
              </li>
            ))}
            {isAdminRole(user.role) && (
              <li>
                <Link to="/admin" onClick={close} className={itemClass}>
                  Admin
                </Link>
              </li>
            )}
            <li>
              <button
                type="button"
                onClick={() => {
                  close();
                  onLogout();
                }}
                className={`${itemClass} text-red-300`}
              >
                Cerrar sesión
              </button>
            </li>
          </ul>
        </div>
      )}
    </div>
  );
};
