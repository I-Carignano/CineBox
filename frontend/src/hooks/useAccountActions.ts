// "Salir" y "Cambiar cuenta" (DF69), usados por el header, el menú del avatar y el menú del perfil.
// signOut borra la sesión EN LA BASE (no solo la cookie). Después va a la pantalla que corresponde con una recarga
// completa en vez de navigate(): arranca de cero el estado de useSession (con navigate() se vería un instante la
// sesión vieja) y la caché de RTK Query, así no queda nada del usuario. replace: "atrás" no vuelve a una pantalla
// privada.
// - logout: vuelve al inicio ("/", que muestra el catálogo), como pide la consigna.
// - switchAccount: lleva a /login, donde el último email usado ya está escrito (lib/last-email.ts).
import { useState } from "react";
import { signOut } from "../lib/auth-client";

export const useAccountActions = () => {
  const [error, setError] = useState<string | null>(null);

  const leaveTo = (path: string) => async () => {
    const { error: signOutError } = await signOut();
    if (signOutError) {
      setError(signOutError.message ?? "No se pudo cerrar la sesión");
      return;
    }
    window.location.replace(path);
  };

  return { error, logout: leaveTo("/"), switchAccount: leaveTo("/login") };
};
