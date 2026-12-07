import { lazy } from "react";

// Pantallas con carga bajo demanda. Las pesadas (Descubrir, el asistente y el panel de administración) se bajan recién cuando se entra a
// ellas: el resto de la app carga más rápido y el bundle inicial queda más chico. Exportan con nombre, de ahí el
// `.then` que lo pasa a `default`, que es lo que pide React.lazy.
export const Discover = lazy(() =>
  import("../pages/Discover").then((m) => ({ default: m.Discover })),
);
export const Assistant = lazy(() =>
  import("../pages/Assistant").then((m) => ({ default: m.Assistant })),
);
export const AdminTitles = lazy(() =>
  import("../pages/AdminTitles").then((m) => ({ default: m.AdminTitles })),
);
export const AdminUsers = lazy(() =>
  import("../pages/AdminUsers").then((m) => ({ default: m.AdminUsers })),
);
export const AdminReviews = lazy(() =>
  import("../pages/AdminReviews").then((m) => ({ default: m.AdminReviews })),
);
export const AdminLists = lazy(() =>
  import("../pages/AdminLists").then((m) => ({ default: m.AdminLists })),
);
