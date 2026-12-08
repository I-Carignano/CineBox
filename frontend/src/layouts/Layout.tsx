// Layout general (DISENO §4, DF34, DF69). Se monta una sola vez; al navegar solo cambia lo que renderiza <Outlet />.
// - Escritorio (>= 1024 px, DF76): una sola fila centrada en vertical con la marca, un bloque central (los 6 links +
//   buscador + Asistente) y la cuenta (separador, nivel, avatar con flecha y Salir). Tres variantes según el ancho:
//   COMPACTA (1024 a 1359 px): grilla de 3 columnas (marca al inicio, cuenta al final, bloque centrado); todo en solo
//   ícono de 40 px con aria-label y tooltip, y el buscador como campo corto. INTERMEDIA (1360 a 1639 px): casi todo el
//   ancho (24 px de margen; pasando 1480 px el conjunto se centra); links con ícono y texto, buscador de 140 a 180 px y
//   Salir en solo ícono. AMPLIA (1640 px o más): el conjunto completo, centrado y con márgenes iguales (no a todo el
//   ancho); logo a 72 px de Inicio, buscador de 300 a 360 px y Asistente y Salir con texto.
//   Los 6 links y Asistente comparten la misma clase (barItemClass). El buscador es SIEMPRE un campo con lupa y
//   "Buscar...", y queda a la misma distancia visible de Comunidad y de Asistente.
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

// Los 7 ítems del bloque central (los 6 links y "Asistente") comparten EXACTAMENTE la misma clase, el mismo ícono
// (size-5) y el mismo texto (15 px, font-medium): nunca un tamaño distinto entre unos y otros. Compacta: solo ícono en
// un botón de 40 px (el nombre va en aria-label y tooltip); desde 1360 px, ícono + texto; desde 1640 px, un poco más de aire.
const BAR_ICON = "size-5";
const BAR_LABEL = "hidden min-[1360px]:inline";
const barItemClass = ({ isActive }: { isActive: boolean }) =>
  `flex size-10 items-center justify-center rounded-lg text-[15px] font-medium whitespace-nowrap transition min-[1360px]:w-auto min-[1360px]:gap-1.5 min-[1360px]:px-2 min-[1640px]:gap-2 min-[1640px]:px-2.5 ${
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
        <div className="mx-auto flex h-16 items-center px-3 min-[1360px]:w-full min-[1360px]:max-w-[1480px] min-[1640px]:w-max min-[1640px]:max-w-none min-[1640px]:px-4 sm:px-4 lg:max-[1640px]:px-6 lg:max-[1360px]:grid lg:max-[1360px]:w-full lg:max-[1360px]:grid-cols-[minmax(max-content,1fr)_auto_minmax(max-content,1fr)]">
          {/* Marca: claqueta (decorativa, alt vacío) + wordmark en texto HTML, nítido a cualquier tamaño.
              El nombre accesible del link lo da aria-label. */}
          <Link
            to="/"
            aria-label="CineBox, ir al inicio"
            className="flex shrink-0 items-center gap-1.5 rounded lg:gap-2 lg:max-[1360px]:justify-self-start"
          >
            <img
              src="/brand/icon-clapper.png"
              alt=""
              width={34}
              height={32}
              className="h-7 w-auto max-[359px]:h-6"
            />
            <span className="font-display text-lg font-bold max-[359px]:text-base">
              Cine<span className="text-gold">Box</span>
            </span>
          </Link>

          {/* ESCRITORIO, bloque central: los 6 links, el buscador y Asistente en una fila. El buscador queda a la misma
              distancia visible de Comunidad y de Asistente: el margen compensa el padding de cada botón. */}
          <div className="hidden min-w-0 items-center min-[1360px]:ml-3.5 min-[1360px]:flex-1 min-[1640px]:ml-[60px] min-[1640px]:flex-none lg:flex lg:max-[1360px]:justify-self-center">
            <nav aria-label="Principal" className="min-[1360px]:flex-[1_0_auto]">
              <ul className="flex items-center gap-3 min-[1360px]:justify-between min-[1360px]:gap-0 min-[1640px]:justify-start min-[1640px]:gap-1">
                {DESKTOP_NAV.map(({ to, label, name, icon: Icon }) => (
                  <li key={to}>
                    <NavLink
                      to={to}
                      end={to === "/"}
                      aria-label={name ?? label}
                      title={name ?? label}
                      className={barItemClass}
                    >
                      <Icon className={BAR_ICON} />
                      <span className={BAR_LABEL}>{label}</span>
                    </NavLink>
                  </li>
                ))}
              </ul>
            </nav>

            <form
              role="search"
              onSubmit={handleSearch}
              className="relative mx-5 w-[170px] shrink-0 min-[1360px]:mr-2 min-[1360px]:ml-2.5 min-[1360px]:w-auto min-[1360px]:max-w-[180px] min-[1360px]:min-w-[140px] min-[1360px]:flex-[1_1_140px] min-[1640px]:mr-3 min-[1640px]:ml-3.5 min-[1640px]:w-[clamp(300px,calc(300px+(100vw-1640px)*0.5),360px)] min-[1640px]:max-w-none min-[1640px]:flex-none"
            >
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
                className="h-10 w-full rounded-lg border border-border bg-surface-2 pr-3 pl-9 text-sm"
              />
            </form>

            {/* Asistente: sin sesión, la ruta manda a /login y después vuelve. */}
            <NavLink
              to="/asistente"
              aria-label="Asistente"
              title="Asistente"
              className={barItemClass}
            >
              <ChatIcon className={BAR_ICON} />
              <span className={BAR_LABEL}>Asistente</span>
            </NavLink>
          </div>

          {/* CELULAR Y TABLET (< 1024 px): igual que siempre. Buscar, Asistente, Comunidad, Administración (solo admin
              y superadmin) y Mis listas (el panel con las listas propias; sin sesión lleva a /login). */}
          <div className="ml-auto flex items-center gap-0.5 lg:hidden">
            <NavLink to="/buscar" aria-label="Buscar" title="Buscar" className={iconLinkClass}>
              <SearchIcon />
            </NavLink>
            <NavLink
              to="/asistente"
              aria-label="Asistente"
              title="Asistente"
              className={iconLinkClass}
            >
              <ChatIcon />
            </NavLink>
            <NavLink
              to="/comunidad"
              aria-label="Comunidad"
              title="Comunidad"
              className={iconLinkClass}
            >
              <UsersIcon />
            </NavLink>
            {user && isAdminRole(user.role) && (
              <NavLink
                to="/admin"
                aria-label="Administración"
                title="Administración"
                className={iconLinkClass}
              >
                <ShieldIcon />
              </NavLink>
            )}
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
          </div>

          {/* ESCRITORIO, cuenta: separador fino, nivel, avatar con su flecha (un solo control) y Salir. Mientras
              isPending no se muestra nada de esto ni "Ingresar": evita el parpadeo al recargar. */}
          {user && (
            <div className="hidden shrink-0 items-center min-[1360px]:ml-2.5 min-[1640px]:ml-2 lg:flex lg:max-[1360px]:justify-self-end">
              <span
                aria-hidden="true"
                className="mr-[18px] ml-1.5 h-6 w-px bg-border min-[1360px]:ml-0"
              />
              <LevelBadge asLink />
              <div className="ml-3">
                <UserMenu user={user} onLogout={logout} onSwitchAccount={switchAccount} />
              </div>
              <button
                type="button"
                onClick={logout}
                aria-label="Salir"
                title="Salir"
                className="-mr-2.5 ml-2 flex size-10 items-center justify-center rounded-lg text-[15px] font-medium text-muted transition hover:bg-surface-2 hover:text-text min-[1640px]:w-auto min-[1640px]:gap-2 min-[1640px]:px-2.5"
              >
                <LogoutIcon className="size-5" />
                <span className="sr-only min-[1640px]:not-sr-only">Salir</span>
              </button>
            </div>
          )}
          {!isPending && !user && (
            <span className="hidden shrink-0 min-[1360px]:ml-4 lg:block lg:max-[1360px]:justify-self-end">
              <Link to="/login" className={buttonClasses("primary", "sm")}>
                Ingresar
              </Link>
            </span>
          )}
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
