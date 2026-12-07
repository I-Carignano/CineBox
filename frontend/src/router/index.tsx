// Árbol de rutas centralizado (data router). Tres niveles de acceso: público, privado y privado por rol.
import { createBrowserRouter, redirect } from "react-router";
import { AdminLayout } from "../layouts/AdminLayout";
import { Layout } from "../layouts/Layout";
import { ADMIN_ROLES } from "../lib/roles";
import { ProfileGate } from "./ProfileGate";
import {
  Discover,
  Assistant,
  Community,
  CommunityProfile,
  AdminTitles,
  AdminUsers,
  AdminReviews,
  AdminLists,
} from "./lazy-pages";
import { LazyPage } from "./LazyPage";
import { ProtectedRoute } from "./ProtectedRoute";
import { CompleteProfile } from "../pages/CompleteProfile";
import { Home } from "../pages/Home";
import { ListDetail } from "../pages/ListDetail";
import { Lists } from "../pages/Lists";
import { Auth } from "../pages/Auth";
import { NotFound } from "../pages/NotFound";
import { Privacy } from "../pages/Privacy";
import { Profile } from "../pages/Profile";
import { Search } from "../pages/Search";
import { SwipeMode } from "../pages/SwipeMode";
import { TitleDetail } from "../pages/TitleDetail";
import { TitleSeason } from "../pages/TitleSeason";
import { TitlesCatalog } from "../pages/TitlesCatalog";
import { Tonight } from "../pages/Tonight";

export const router = createBrowserRouter([
  // Única ruta fuera del ProfileGate: ahí van los usuarios sociales sin username (si estuviera adentro,
  // el guard la redirigiría a sí misma sin parar). Pantalla completa, sin header.
  { path: "/completar-perfil", element: <CompleteProfile /> },

  // Pública y también fuera del ProfileGate: se tiene que poder leer sin sesión y antes de completar el perfil
  // (el link está en login, registro y footer). Usa el Layout para tener header y footer.
  { element: <Layout />, children: [{ path: "/privacidad", element: <Privacy /> }] },

  {
    // ProfileGate: con sesión y sin username, TODAS las rutas de abajo redirigen a /completar-perfil.
    element: <ProfileGate />,
    children: [
      // Fuera del Layout: pantalla completa, sin header. La misma tarjeta con pestañas para las dos
      // (mismo elemento: al cambiar de pestaña no se vuelve a montar).
      { path: "/login", element: <Auth /> },
      { path: "/register", element: <Auth /> },

      {
        path: "/",
        element: <Layout />,
        children: [
          // Públicas
          { index: true, element: <Home /> },
          { path: "titulos", element: <TitlesCatalog /> },
          { path: "titulos/:id", element: <TitleDetail /> },
          { path: "titulos/:id/temporada/:n", element: <TitleSeason /> },
          { path: "buscar", element: <Search /> },
          // Listas (F5): una privada ajena o inexistente muestra el 404 de la app (lo decide la página).
          { path: "listas", element: <Lists /> },
          { path: "listas/:id", element: <ListDetail /> },

          // Las rutas viejas del TP2 siguen andando (links guardados): las películas migradas conservan su _id.
          { path: "peliculas", loader: () => redirect("/titulos") },
          { path: "peliculas/:id", loader: ({ params }) => redirect(`/titulos/${params.id}`) },

          // Descubrir (F10, DF57): los filtros van en la URL.
          {
            path: "descubrir",
            element: (
              <LazyPage>
                <Discover />
              </LazyPage>
            ),
          },
          // ¿Qué veo hoy? (F10, DF55): las respuestas van en la URL.
          { path: "que-veo-hoy", element: <Tonight /> },
          // Comunidad (DF72, DF73): pública y de solo lectura. La pestaña y la página van en la URL.
          {
            path: "comunidad",
            element: (
              <LazyPage>
                <Community />
              </LazyPage>
            ),
          },
          {
            path: "comunidad/usuarios/:id",
            element: (
              <LazyPage>
                <CommunityProfile />
              </LazyPage>
            ),
          },

          // Privada: cualquier usuario logueado. (/mis-peliculas ya no existe desde F1: cae en el 404.)
          {
            element: <ProtectedRoute />,
            children: [
              { path: "perfil", element: <Profile /> },
              {
                path: "asistente",
                element: (
                  <LazyPage>
                    <Assistant />
                  </LazyPage>
                ),
              },
              { path: "deslizar", element: <SwipeMode /> },
            ],
          },

          // Solo admin y superadmin: un user común vuelve a /perfil con el aviso "No tenés permisos".
          {
            element: <ProtectedRoute roles={ADMIN_ROLES} redirectTo="/perfil" />,
            children: [
              {
                path: "admin",
                element: <AdminLayout />,
                children: [
                  {
                    index: true,
                    element: (
                      <LazyPage>
                        <AdminTitles />
                      </LazyPage>
                    ),
                  },
                  {
                    path: "usuarios",
                    element: (
                      <LazyPage>
                        <AdminUsers />
                      </LazyPage>
                    ),
                  },
                  {
                    path: "resenas",
                    element: (
                      <LazyPage>
                        <AdminReviews />
                      </LazyPage>
                    ),
                  },
                  {
                    path: "listas",
                    element: (
                      <LazyPage>
                        <AdminLists />
                      </LazyPage>
                    ),
                  },
                ],
              },
            ],
          },

          { path: "*", element: <NotFound /> },
        ],
      },
    ],
  },
]);
