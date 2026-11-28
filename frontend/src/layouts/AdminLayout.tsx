// Contenedor de las pantallas de administración: pestañas Títulos / Usuarios / Reseñas / Listas y <Outlet /> para la
// que toque.
import { NavLink, Outlet } from "react-router";

const tabClass = ({ isActive }: { isActive: boolean }) =>
  `rounded-t px-4 py-2 text-sm font-medium ${
    isActive ? "border-b-2 border-gold text-gold" : "text-muted hover:text-text"
  }`;

export const AdminLayout = () => {
  return (
    <div className="flex flex-col gap-4">
      <nav
        aria-label="Administración"
        className="flex gap-1 overflow-x-auto border-b border-border"
      >
        {/* end: "/admin" no debe quedar activa cuando se está en "/admin/usuarios" */}
        <NavLink to="/admin" end className={tabClass}>
          Títulos
        </NavLink>
        <NavLink to="/admin/usuarios" className={tabClass}>
          Usuarios
        </NavLink>
        <NavLink to="/admin/resenas" className={tabClass}>
          Reseñas
        </NavLink>
        <NavLink to="/admin/listas" className={tabClass}>
          Listas
        </NavLink>
      </nav>
      <Outlet />
    </div>
  );
};
