// Pie de página de toda la app (Layout, login / registro y completar perfil): marca, accesos, privacidad,
// documentación de la API, repositorio y la atribución obligatoria de TMDB (logo oficial + texto en inglés, tal como
// lo pide TMDB). Las secciones que todavía no existen van como texto "Próximamente", sin link.
// Va con mt-auto dentro de un contenedor flex en columna, así queda pegado al fondo de la ventana cuando el
// contenido es corto.
import { Link } from "react-router";
import { SECONDARY_NAV } from "../lib/nav";
import { TMDB_ATTRIBUTION, TMDB_LOGO_URL } from "../lib/titles";

const REPOSITORY_URL = "https://github.com/I-Carignano/CineBox";
const linkClass = "rounded hover:text-text hover:underline";

// Link a algo que no es del router (Swagger, GitHub): se abre en otra pestaña.
const ExternalLink = ({ href, children }: { href: string; children: string }) => (
  <a href={href} target="_blank" rel="noopener noreferrer" className={linkClass}>
    {children}
    <span className="sr-only"> (se abre en otra pestaña)</span>
  </a>
);

export const Footer = () => {
  return (
    <footer className="mt-auto border-t border-border px-4 pt-6 pb-6 text-sm text-muted">
      <div className="mx-auto flex max-w-7xl flex-col items-center gap-4 text-center">
        <Link to="/" aria-label="CineBox, ir al inicio" className="flex items-center gap-2 rounded">
          <img src="/brand/icon-clapper.png" alt="" width={26} height={24} className="h-6 w-auto" />
          <span className="font-display text-lg font-bold text-text">
            Cine<span className="text-gold">Box</span>
          </span>
        </Link>

        <nav aria-label="Pie de página">
          <ul className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2">
            <li>
              <Link to="/titulos" className={linkClass}>
                Catálogo
              </Link>
            </li>
            {SECONDARY_NAV.map(({ to, label }) => (
              <li key={to}>
                {label} <span className="text-xs text-gold">(Próximamente)</span>
              </li>
            ))}
            <li>
              <Link to="/privacidad" className={linkClass}>
                Privacidad
              </Link>
            </li>
            {/* La sirve el backend (Swagger UI), no el router. */}
            <li>
              <ExternalLink href="/api/docs">Documentación de la API</ExternalLink>
            </li>
            <li>
              <ExternalLink href={REPOSITORY_URL}>Repositorio en GitHub</ExternalLink>
            </li>
          </ul>
        </nav>

        <p className="flex flex-wrap items-center justify-center gap-2 text-xs">
          <a
            href="https://www.themoviedb.org/"
            target="_blank"
            rel="noopener noreferrer"
            className="shrink-0"
          >
            <img src={TMDB_LOGO_URL} alt="TMDB" loading="lazy" className="h-3 w-auto" />
          </a>
          <span>{TMDB_ATTRIBUTION}</span>
        </p>
        <p className="text-xs">© 2026 CineBox</p>
      </div>
    </footer>
  );
};
