// Layout general (DISENO §4, DF34, DF69). Se monta una sola vez; al navegar solo cambia lo que renderiza <Outlet />.
// - Escritorio (>= 1024 px): barra superior fija, ancha y con aire: la marca grande pegada a la izquierda; Inicio ·
//   Catálogo · Qué veo hoy · Listas · Descubrir · Comunidad (cada uno con ícono; el texto, desde 1280 px, y en 1024
//   solo el ícono con aria-label); a la derecha, buscador (input desde 1536 px; antes, la lupa: a 1280 px el texto de
//   los links ocupa el lugar), ícono del Asistente y, con sesión, la insignia de nivel, el avatar con su menú y
//   "Salir"; sin sesión, "Ingresar".
// - Celular y tablet (< 1024 px): barra de arriba con la marca (más chica, para que entren los íconos) y, a la
//   derecha, Buscar, Asistente, Comunidad, Administración (solo admin y superadmin) y Mis listas (sin sesión, Asistente
//   y Mis listas llevan a /login) y barra de abajo fija con 6 ítems: Inicio · Catálogo · Qué veo · Listas · Descubrir ·
//   Perfil. El nivel y el menú de cuenta están en el menú del perfil.
// Las NavLink ponen aria-current="page" solas en la activa y el foco visible lo da el estilo global (index.css).
import { useState, type FormEvent } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router";
import { Footer } from "../components/Footer";
import { LevelBadge } from "../components/LevelBadge";
import { MyListsButton } from "../components/MyListsButton";
import { UserMenu } from "../components/UserMenu";
import { buttonClasses } from "../components/ui/button-classes";
import {
  ChatIcon,
  ListIcon,
  LogoutIcon,
  SearchIcon,
  ShieldIcon,
  UsersIcon,
} from "../components/ui/icons";
import { useAccountActions } from "../hooks/useAccountActions";
import { useScrollMemory } from "../hooks/useScrollMemory";
import { useSession } from "../lib/auth-client";
import { isAdminRole } from "../lib/roles";
import { BOTTOM_NAV, DESKTOP_NAV } from "../lib/nav";

const topLinkClass = ({ isActive }: { isActive: boolean }) =>
  `flex items-center gap-2 rounded-lg px-2.5 py-2 text-sm font-medium whitespace-nowrap transition ${
    isActive ? "bg-gold-soft text-gold" : "text-muted hover:bg-surface-2 hover:text-text"
  }`;

const bottomLinkClass = ({ isActive }: { isActive: boolean }) =>
  `flex flex-col items-center gap-0.5 rounded-lg py-2 text-[11px] font-medium transition ${
    isActive ? "text-gold" : "text-muted hover:text-text"
  }`;

// Botón de solo ícono de la barra (lupa, asistente...): el nombre va en aria-label y en el tooltip.
const iconLinkClass = ({ isActive }: { isActive: boolean }) =>
  `rounded-lg p-2 transition ${
    isActive ? "bg-gold-soft text-gold" : "text-muted hover:bg-surface-2 hover:text-text"
  }`;

export const Layout = () => {
  const { data: session, isPending } = useSession();
  const user = session?.user;
  const navigate = useNavigate();
  const { error: accountError, logout, switchAccount } = useAccountActions();
  const [query, setQuery] = useState("");
  const { pathname } = useLocation();

  // Página nueva: arriba. Atrás: donde se estaba (DF50).
  useScrollMemory();

  // El buscador del header navega a la página de búsqueda (/buscar?q=...), que busca en el catálogo y en TMDB.
  const handleSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const q = query.trim();
    navigate(q ? `/buscar?q=${encodeURIComponent(q)}` : "/buscar");
  };

  return (
    // Padding inferior en celular: ni el contenido ni el footer quedan tapados por la barra inferior.
    <div className="flex min-h-screen flex-col pb-[calc(4rem+env(safe-area-inset-bottom))] lg:pb-0">
      <header className="sticky top-0 z-30 border-b border-border bg-surface/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-[1600px] items-center px-3 sm:px-4">
          {/* Marca: claqueta (decorativa, alt vacío) + wordmark en texto HTML, nítido a cualquier tamaño.
              El nombre accesible del link lo da aria-label. */}
          <Link
            to="/"
            aria-label="CineBox, ir al inicio"
            className="flex shrink-0 items-center gap-1.5 rounded lg:gap-2.5"
          >
            <img
              src="/brand/icon-clapper.png"
              alt=""
              width={34}
              height={32}
              className="h-7 w-auto max-[359px]:h-6 lg:h-9"
            />
            <span className="font-display text-lg font-bold max-[359px]:text-base lg:text-2xl">
              Cine<span className="text-gold">Box</span>
            </span>
          </Link>

          {/* Escritorio: links con ícono. En 1024 px solo el ícono (el nombre sigue en aria-label y tooltip). */}
          <nav aria-label="Principal" className="ml-6 hidden lg:block">
            <ul className="flex items-center gap-1 xl:gap-1.5 2xl:gap-3">
              {DESKTOP_NAV.map(({ to, label, name, icon: Icon }) => (
                <li key={to}>
                  <NavLink
                    to={to}
                    end={to === "/"}
                    aria-label={name ?? label}
                    title={name ?? label}
                    className={topLinkClass}
                  >
                    <Icon className="size-5" />
                    <span className="hidden xl:inline">{label}</span>
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>

          <div className="ml-auto flex items-center gap-0.5 lg:gap-3 xl:gap-4">
            {/* Escritorio ancho (1536 px o más): el buscador completo. */}
            <form role="search" onSubmit={handleSearch} className="relative hidden 2xl:block">
              <label htmlFor="header-search" className="sr-only">
                Buscar películas y series
              </label>
              <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
              <input
                id="header-search"
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Buscar..."
                className="w-64 rounded-lg border border-border bg-surface-2 py-2 pr-3 pl-9 text-sm"
              />
            </form>

            {/* Celular, tablet y escritorio de menos de 1536 px: la lupa. */}
            <NavLink
              to="/buscar"
              aria-label="Buscar"
              title="Buscar"
              className={(state) => `${iconLinkClass(state)} 2xl:hidden`}
            >
              <SearchIcon />
            </NavLink>

            {/* Asistente: sin sesión, la ruta manda a /login y después vuelve. */}
            <NavLink
              to="/asistente"
              aria-label="Asistente"
              title="Asistente"
              className={iconLinkClass}
            >
              <ChatIcon />
            </NavLink>

            {/* Celular y tablet: Comunidad (con o sin sesión), Administración (solo admin y superadmin) y Mis listas
                (el panel con las listas propias; sin sesión lleva a /login). En escritorio estos tres están en la
                barra o en el menú del avatar. */}
            <NavLink
              to="/comunidad"
              aria-label="Comunidad"
              title="Comunidad"
              className={(state) => `${iconLinkClass(state)} lg:hidden`}
            >
              <UsersIcon />
            </NavLink>
            {user && isAdminRole(user.role) && (
              <NavLink
                to="/admin"
                aria-label="Administración"
                title="Administración"
                className={(state) => `${iconLinkClass(state)} lg:hidden`}
              >
                <ShieldIcon />
              </NavLink>
            )}
            <span className="lg:hidden">
              {user ? (
                <MyListsButton />
              ) : (
                <Link
                  to="/perfil?actividad=listas"
                  aria-label="Mis listas"
                  title="Mis listas"
                  className="block rounded-lg p-2 text-muted transition hover:bg-surface-2 hover:text-text"
                >
                  <ListIcon />
                </Link>
              )}
            </span>

            {/* Escritorio con sesión: nivel, menú del perfil y Salir. Mientras isPending no se muestra nada de esto
                ni "Ingresar": evita el parpadeo al recargar. */}
            {user && (
              <div className="hidden items-center gap-2 lg:flex">
                <LevelBadge asLink />
                <UserMenu user={user} onLogout={logout} onSwitchAccount={switchAccount} />
                <button
                  type="button"
                  onClick={logout}
                  title="Salir"
                  className="flex items-center gap-1.5 rounded-lg p-2 text-sm font-medium text-muted transition hover:bg-surface-2 hover:text-text xl:px-2.5"
                >
                  <LogoutIcon className="size-5" />
                  <span className="sr-only xl:not-sr-only">Salir</span>
                </button>
              </div>
            )}
            {!isPending && !user && (
              <span className="hidden lg:block">
                <Link to="/login" className={buttonClasses("primary", "sm")}>
                  Ingresar
                </Link>
              </span>
            )}
          </div>
        </div>
      </header>

      {accountError && (
        <p role="alert" className="bg-danger/10 px-4 py-2 text-center text-sm text-red-300">
          {accountError}
        </p>
      )}

      {/* El inicio arma su propio contenedor: su carrusel va a todo el ancho. */}
      <main
        className={
          pathname === "/"
            ? "w-full flex-1"
            : "mx-auto w-full max-w-7xl flex-1 px-4 py-4 sm:px-6 sm:py-6"
        }
      >
        <Outlet />
      </main>
      <Footer />

      <nav
        aria-label="Principal"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden"
      >
        <ul className="grid grid-cols-6">
          {BOTTOM_NAV.map(({ to, label, name, icon: Icon }) => (
            <li key={to}>
              <NavLink to={to} end={to === "/"} aria-label={name} className={bottomLinkClass}>
                <Icon className="size-6" />
                {label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
};
