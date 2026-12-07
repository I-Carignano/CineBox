// Helpers de la Comunidad (DF73): rutas, pestañas y la conversión de una lista destacada a la card de /listas.
import type { CommunityList } from "../types/community";
import type { ListOwner, ListSummary } from "../types/list";

export const userPath = (id: string): string => `/comunidad/usuarios/${encodeURIComponent(id)}`;

// En este orden (DF73): primero quién es quién, después lo que arman y al final lo que opinan.
export const COMMUNITY_TABS = [
  { value: "criticos", label: "Ranking de críticos" },
  { value: "listas", label: "Listas destacadas" },
  { value: "resenas", label: "Reseñas recientes" },
] as const;
export type CommunityTab = (typeof COMMUNITY_TABS)[number]["value"];

// Sin ?tab, la primera. Los ?tab de antes (resenas, listas, criticos) siguen funcionando.
export const DEFAULT_TAB: CommunityTab = "criticos";

export const toTab = (value: string | null): CommunityTab =>
  COMMUNITY_TABS.find((tab) => tab.value === value)?.value ?? DEFAULT_TAB;

// "Ver todo" del inicio: a la pestaña que corresponde.
export const communityTabPath = (tab: CommunityTab): string => `/comunidad?tab=${tab}`;

export const CRITICS_LIMIT = 20;
export const REVIEWS_PAGE_SIZE = 10;
export const LISTS_PAGE_SIZE = 12;

// La lista destacada con la forma que espera ListCard (todas son públicas y activas: el backend no manda otras).
export const toListSummary = (
  list: Omit<CommunityList, "owner">,
  owner: ListOwner,
): ListSummary => ({
  _id: list.id,
  ownerId: owner.id,
  name: list.name,
  description: list.description ?? undefined,
  isPublic: true,
  active: true,
  deletedAt: null,
  createdAt: list.updatedAt,
  updatedAt: list.updatedAt,
  owner,
  itemsCount: list.itemsCount,
  posters: list.posters,
});
