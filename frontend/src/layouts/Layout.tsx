// Layout general (DISENO §4, DF34). Se monta una sola vez; al navegar solo cambia lo que renderiza <Outlet />.
// - Desktop (>= 768 px): barra superior fija con la marca, Inicio · Catálogo · Listas · Asistente (y desde 1024 px
//   también Descubrir · ¿Qué veo hoy? · Comunidad), buscador (input desde 1280 px; antes, ícono), "Mis listas" (con
//   sesión) y avatar con menú (o "Ingresar").
// - Mobile: header con la marca, botón de buscar, "Mis listas" (solo ícono) y avatar, más una barra inferior fija
//   con 6 íconos (DF44): Inicio · Catálogo · Buscar · Listas · Asistente · Perfil. Descubrir, ¿Qué veo hoy? y
//   Comunidad quedan en el menú del avatar (lib/nav.ts).
// Las NavLink ponen aria-current="page" solas en la activa.
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate, useNavigationType } from "react-router";
import { Footer } from "../components/Footer";
import { MyListsButton } from "../components/MyListsButton";
import { UserMenu } from "../components/UserMenu";
import { buttonClasses } from "../components/ui/button-classes";
import { ChatIcon, FilmIcon, HomeIcon, ListIcon, SearchIcon, UserIcon } from "../components/ui/icons";
import { signOut, useSession } from "../lib/auth-client";
import { PRIMARY_NAV, SECONDARY_NAV, type NavItem } from "../lib/nav";

// Los 6 entran con texto en 375 px (también en 320). Asistente y Perfil sin sesión caen en ProtectedRoute: van a
// /login y después vuelven.
const BOTTOM_ITEMS: NavItem[] = [
  { to: "/", label: "Inicio", icon: HomeIcon },
  { to: "/titulos", label: "Catálogo", icon: FilmIcon },
  { to: "/buscar", label: "Buscar", icon: SearchIcon },
  { to: "/listas", label: "Listas", icon: ListIcon },
  { to: "/asistente", label: "Asistente", icon: ChatIcon },
  { to: "/perfil", label: "Perfil", icon: UserIcon },
];

// Padding chico y sin cortar renglones: con 7 links (desde 1024 px) entran justos.
const topLinkClass = ({ isActive }: { isActive: boolean }) =>
  `rounded-lg px-2 py-2 text-sm font-medium whitespace-nowrap transition xl:px-2.5 ${
    isActive ? "bg-gold-soft text-gold" : "text-muted hover:bg-surface-2 hover:text-text"
  }`;

const bottomLinkClass = ({ isActive }: { isActive: boolean }) =>
  `flex flex-col items-center gap-0.5 rounded-lg py-2 text-[11px] font-medium transition ${
    isActive ? "text-gold" : "text-muted hover:text-text"
  }`;

export const Layout = () => {
  const { data: session, isPending } = useSession();
  const user = session?.user;
  const navigate = useNavigate();
  const [logoutError, setLogoutError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const { pathname } = useLocation();
  const navigationType = useNavigationType();

  const lastPathname = useRef(pathname);

  // Al entrar a otra página se arranca arriba: desde una tarjeta o el pie se llega con la página muy bajada. Solo si
  // cambió la ruta (un filtro en la URL no mueve nada) y no con "atrás" del navegador (POP).
  useEffect(() => {
    if (lastPathname.current === pathname) return;
    lastPathname.current = pathname;
    if (navigationType !== "POP") window.scrollTo(0, 0);
  }, [pathname, navigationType]);

  // signOut borra la sesión EN LA BASE (no solo la cookie). Después va al inicio ("/", que muestra el catálogo),
  // como pide la consigna. Recarga completa en vez de navigate(): arranca de cero el estado de useSession (con
  // navigate() se vería un instante la sesión vieja) y la caché de RTK Query, así no queda nada del usuario.
  // replace: "atrás" no vuelve a la pantalla privada en la que estaba.
  const handleLogout = async () => {
    const { error } = await signOut();
    if (error) {
      setLogoutError(error.message ?? "No se pudo cerrar la sesión");
      return;
    }
    window.location.replace("/");
  };

  // El buscador del header navega a la página de búsqueda (/buscar?q=...), que busca en el catálogo y en TMDB.
  const handleSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const q = query.trim();
    navigate(q ? `/buscar?q=${encodeURIComponent(q)}` : "/buscar");
  };

  return (
    // Padding inferior en mobile: ni el contenido ni el footer quedan tapados por la barra inferior.
    <div className="flex min-h-screen flex-col pb-[calc(4rem+env(safe-area-inset-bottom))] md:pb-0">
      <header className="sticky top-0 z-30 border-b border-border bg-surface/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-4 px-4 sm:px-6">
          {/* Marca: claqueta (decorativa, alt vacío) + wordmark en texto HTML, nítido a cualquier tamaño.
              El nombre accesible del link lo da aria-label. */}
          <Link
            to="/"
            aria-label="CineBox, ir al inicio"
            className="flex shrink-0 items-center gap-2 rounded"
          >
            <img
              src="/brand/icon-clapper.png"
              alt=""
              width={34}
              height={32}
              className="h-8 w-auto"
            />
            <span className="font-display text-xl font-bold">
              Cine<span className="text-gold">Box</span>
            </span>
          </Link>

          <nav aria-label="Principal" className="hidden md:block">
            <ul className="flex items-center gap-1">
              {PRIMARY_NAV.map(({ to, label }) => (
                <li key={to}>
                  <NavLink to={to} end={to === "/"} className={topLinkClass}>
                    {label}
                  </NavLink>
                </li>
              ))}
              {/* Entre 768 y 1024 px no entran: están en el menú del avatar. */}
              {SECONDARY_NAV.map(({ to, label }) => (
                <li key={to} className="hidden lg:block">
                  <NavLink to={to} className={topLinkClass}>
                    {label}
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>

          <div className="ml-auto flex items-center gap-2">
            <form role="search" onSubmit={handleSearch} className="relative hidden xl:block">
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

            <Link
              to="/buscar"
              aria-label="Buscar"
              className="rounded-lg p-2 text-muted transition hover:bg-surface-2 hover:text-text xl:hidden"
            >
              <SearchIcon />
            </Link>

            {/* Mientras isPending no se muestra ni avatar ni "Ingresar": evita el parpadeo al recargar. */}
            {user && <MyListsButton />}
            {user && <UserMenu user={user} onLogout={handleLogout} />}
            {!isPending && !user && (
              <Link to="/login" className={buttonClasses("primary", "sm")}>
                Ingresar
              </Link>
            )}
          </div>
        </div>
      </header>

      {logoutError && (
        <p role="alert" className="bg-danger/10 px-4 py-2 text-center text-sm text-red-300">
          {logoutError}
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
        className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        <ul className="grid grid-cols-6">
          {BOTTOM_ITEMS.map(({ to, label, icon: Icon }) => (
            <li key={to}>
              <NavLink to={to} end={to === "/"} className={bottomLinkClass}>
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
