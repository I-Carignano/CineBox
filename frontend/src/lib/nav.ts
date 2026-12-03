// Ítems de la navegación principal (DF34), compartidos por el Layout (header y barra inferior) y el menú del avatar.
// - PRIMARY_NAV: siempre a la vista (header desde 768 px y barra inferior en celular).
// - SECONDARY_NAV: en el header recién desde 1024 px; más chico (celular y tablet) van al menú del avatar.
import type { ComponentType } from "react";
import {
  ChatIcon,
  CompassIcon,
  FilmIcon,
  HomeIcon,
  ListIcon,
  SparklesIcon,
  UsersIcon,
} from "../components/ui/icons";

export interface NavItem {
  to: string;
  label: string;
  icon: ComponentType<{ className?: string }>;
}

// Inicio es "/" (hoy redirige al catálogo; desde F9 es la home). Catálogo es /titulos, siempre en el menú.
export const PRIMARY_NAV: NavItem[] = [
  { to: "/", label: "Inicio", icon: HomeIcon },
  { to: "/titulos", label: "Catálogo", icon: FilmIcon },
  { to: "/listas", label: "Listas", icon: ListIcon },
  // F8: pide sesión (sin ella, la ruta manda a /login y después vuelve).
  { to: "/asistente", label: "Asistente", icon: ChatIcon },
];

export const SECONDARY_NAV: NavItem[] = [
  { to: "/descubrir", label: "Descubrir", icon: CompassIcon },
  { to: "/que-veo-hoy", label: "¿Qué veo hoy?", icon: SparklesIcon },
  { to: "/comunidad", label: "Comunidad", icon: UsersIcon },
];
