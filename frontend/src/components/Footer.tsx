// Pie de página chico y centrado: "© 2026 CineBox · Privacidad · Documentación de la API" y la atribución obligatoria de TMDB (logo
// oficial + texto en inglés, tal como lo pide TMDB). Lo usan el Layout y las pantallas de login/registro.
// Va con mt-auto dentro de un contenedor flex en columna, así queda pegado al fondo de la ventana cuando el
// contenido es corto; el padding superior lo separa de las tarjetas cuando es largo.
import { Link } from "react-router";
import { TMDB_ATTRIBUTION, TMDB_LOGO_URL } from "../lib/titles";

export const Footer = () => {
  return (
    <footer className="mt-auto flex flex-col items-center gap-2 px-4 pt-8 pb-6 text-center text-xs text-muted">
      <p>
        © 2026 CineBox ·{" "}
        <Link to="/privacidad" className="underline hover:text-text">
          Privacidad
        </Link>{" "}
        ·{" "}
        {/* La sirve el backend (Swagger UI en /api/docs), no el router: link común, en otra pestaña. */}
        <a
          href="/api/docs"
          target="_blank"
          rel="noopener noreferrer"
          className="underline hover:text-text"
        >
          Documentación de la API
          <span className="sr-only"> (se abre en otra pestaña)</span>
        </a>
      </p>
      <p className="flex flex-wrap items-center justify-center gap-2">
        <a href="https://www.themoviedb.org/" target="_blank" rel="noopener noreferrer" className="shrink-0">
          <img src={TMDB_LOGO_URL} alt="TMDB" loading="lazy" className="h-3 w-auto" />
        </a>
        <span>{TMDB_ATTRIBUTION}</span>
      </p>
    </footer>
  );
};
