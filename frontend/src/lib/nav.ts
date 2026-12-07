// Ítems de la navegación (DF34, reordenada en DF69), compartidos por el Layout y el pie.
// - DESKTOP_NAV: links de la barra superior desde 1024 px (con ícono; el texto, desde 1280 px).
// - BOTTOM_NAV: barra inferior del celular y la tablet (< 1024 px), 6 ítems con ícono y texto corto.
// Perfil, Asistente y Mis listas piden sesión: sin ella la ruta manda a /login y después vuelve.
import type { ComponentType } from "react";
import {
  CompassIcon,
  FilmIcon,
  HomeIcon,
  ListIcon,
  SparklesIcon,
  UserIcon,
  UsersIcon,
} from "../components/ui/icons";

export interface NavItem {
  to: string;
  label: string; // lo que se ve
  name?: string; // nombre completo para lectores de pantalla y tooltip, si el texto es más corto
  icon: ComponentType<{ className?: string }>;
}

// Inicio es "/" (la home, F9). Catálogo es /titulos.
export const DESKTOP_NAV: NavItem[] = [
  { to: "/", label: "Inicio", icon: HomeIcon },
  { to: "/titulos", label: "Catálogo", icon: FilmIcon },
  { to: "/que-veo-hoy", label: "Qué veo hoy", name: "¿Qué veo hoy?", icon: SparklesIcon },
  { to: "/listas", label: "Listas", icon: ListIcon },
  { to: "/descubrir", label: "Descubrir", icon: CompassIcon },
  { to: "/comunidad", label: "Comunidad", icon: UsersIcon },
];

// Los 6 entran con texto en 375 px (también en 320). La búsqueda no está acá: es la lupa de la barra de arriba.
export const BOTTOM_NAV: NavItem[] = [
  { to: "/", label: "Inicio", icon: HomeIcon },
  { to: "/titulos", label: "Catálogo", icon: FilmIcon },
  { to: "/que-veo-hoy", label: "Qué veo", name: "¿Qué veo hoy?", icon: SparklesIcon },
  { to: "/listas", label: "Listas", icon: ListIcon },
  { to: "/descubrir", label: "Descubrir", icon: CompassIcon },
  { to: "/perfil", label: "Perfil", icon: UserIcon },
];
