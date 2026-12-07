// Último email con el que se ingresó (DF69), para "Cambiar cuenta": cierra la sesión y deja el login con el email ya
// escrito. Se guarda SOLO el email en localStorage, y solo cuando se ingresa con email y contraseña; nunca la contraseña.
// Si el navegador no deja usar localStorage (modo privado, bloqueado), simplemente no se guarda.
const KEY = "cinebox:last-email";

export const readLastEmail = (): string => {
  try {
    return localStorage.getItem(KEY) ?? "";
  } catch {
    return "";
  }
};

export const saveLastEmail = (email: string): void => {
  try {
    localStorage.setItem(KEY, email);
  } catch {
    // sin almacenamiento: no pasa nada
  }
};
