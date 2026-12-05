// Pie de página de toda la app (Layout, login / registro y completar perfil): columna de marca, columnas CineBox,
// Géneros y Ayuda y, abajo, el copyright y la atribución obligatoria de TMDB (logo oficial + texto en inglés, tal como
// lo pide TMDB). Lo que todavía no existe va como texto "Próximamente", sin link.
// No hay columna de plataformas porque el catálogo no filtra por plataforma.
// Va con mt-auto dentro de un contenedor flex en columna, así queda pegado al fondo de la ventana cuando el
// contenido es corto.
import type { ReactNode } from "react";
import { Link } from "react-router";
import { GENRE_LABELS, TMDB_ATTRIBUTION, TMDB_LOGO_URL, type Genre } from "../lib/titles";

const REPOSITORY_URL = "https://github.com/I-Carignano/CineBox";
const linkClass = "rounded transition hover:text-text hover:underline";

// Los géneros con más movimiento; cada uno abre el catálogo ya filtrado (?genre=).
const FOOTER_GENRES: Genre[] = [
  "accion",
  "comedia",
  "drama",
  "terror",
  "ciencia_ficcion",
  "animacion",
  "romance",
  "documental",
];

const Column = ({ title, children }: { title: string; children: ReactNode }) => (
  <div className="flex min-w-0 flex-col gap-3">
    <h2 className="text-xs font-semibold tracking-wider text-gold uppercase">{title}</h2>
    <ul className="flex flex-col gap-2">{children}</ul>
  </div>
);

const RouteItem = ({ to, children }: { to: string; children: string }) => (
  <li>
    <Link to={to} className={linkClass}>
      {children}
    </Link>
  </li>
);

const SoonItem = ({ label }: { label: string }) => (
  <li className="flex flex-wrap items-center gap-x-1.5">
    <span>{label}</span>
    <span className="text-xs text-gold">(Próximamente)</span>
  </li>
);

// Link a algo que no es del router (Swagger, GitHub): se abre en otra pestaña.
const ExternalItem = ({ href, children }: { href: string; children: string }) => (
  <li>
    <a href={href} target="_blank" rel="noopener noreferrer" className={linkClass}>
      {children}
      <span className="sr-only"> (se abre en otra pestaña)</span>
    </a>
  </li>
);

export const Footer = () => {
  return (
    <footer className="mt-auto border-t border-border px-4 pt-10 pb-6 text-sm text-muted sm:px-6">
      <div className="mx-auto flex max-w-7xl flex-col gap-8">
        {/* Celular: la marca arriba y las columnas de a dos. */}
        <div className="grid grid-cols-2 gap-x-6 gap-y-8 md:grid-cols-[2fr_1fr_1fr_1fr]">
          <div className="col-span-2 flex flex-col items-start gap-3 md:col-span-1">
            <Link
              to="/"
              aria-label="CineBox, ir al inicio"
              className="flex items-center gap-2 rounded"
            >
              <img
                src="/brand/icon-clapper.png"
                alt=""
                width={34}
                height={32}
                className="h-8 w-auto"
              />
              <span className="font-display text-xl font-bold text-text">
                Cine<span className="text-gold">Box</span>
              </span>
            </Link>
            <p>Tu catálogo de películas y series</p>
          </div>

          <nav aria-label="Pie de página" className="contents">
            <Column title="CineBox">
              <RouteItem to="/titulos">Catálogo</RouteItem>
              <RouteItem to="/listas">Listas</RouteItem>
              <RouteItem to="/asistente">Asistente</RouteItem>
              <RouteItem to="/deslizar">Modo deslizar</RouteItem>
              <RouteItem to="/que-veo-hoy">¿Qué veo hoy?</RouteItem>
            </Column>
            <Column title="Géneros">
              {FOOTER_GENRES.map((genre) => (
                <RouteItem key={genre} to={`/titulos?genre=${genre}`}>
                  {GENRE_LABELS[genre]}
                </RouteItem>
              ))}
            </Column>
            <Column title="Ayuda">
              <RouteItem to="/privacidad">Privacidad</RouteItem>
              <SoonItem label="Términos" />
              <SoonItem label="Contacto" />
              {/* La sirve el backend (Swagger UI), no el router. */}
              <ExternalItem href="/api/docs">Documentación de la API</ExternalItem>
              <ExternalItem href={REPOSITORY_URL}>Repositorio en GitHub</ExternalItem>
            </Column>
          </nav>
        </div>

        <div className="flex flex-col items-center gap-3 border-t border-border pt-5 text-center text-xs">
          <p>© 2026 CineBox</p>
          <p className="flex flex-wrap items-center justify-center gap-2">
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
        </div>
      </div>
    </footer>
  );
};
