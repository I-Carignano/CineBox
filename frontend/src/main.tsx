import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Provider } from "react-redux";
import { RouterProvider } from "react-router/dom";
import { ToastProvider } from "./components/ui/Toaster";
import "./index.css";
import { store } from "./store";
import { router } from "./router";

// No hace falta pedir la sesión al cargar: useSession() la consulta sola y se actualiza después de signIn / signOut.
// ToastProvider envuelve al router para que cualquier pantalla pueda mostrar un aviso con useToast().
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Provider store={store}>
      <ToastProvider>
        <RouterProvider router={router} />
      </ToastProvider>
    </Provider>
  </StrictMode>,
);
