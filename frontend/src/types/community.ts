// Misma forma que las respuestas de /api/comunidad y /api/inicio/comunidad (backend: services/community.service.ts,
// SPEC §4.10, DF72). Todo público y de solo lectura: el usuario llega solo con id, nombre, @usuario, foto y nivel
// (nunca email ni rol).
import type { TitleType } from "../lib/titles";
import type { ListOwner } from "./list";
import type { RatingAuthor } from "./rating";

// El nivel de DF41 (por títulos vistos). key: espectador, aficionado, cinefilo, erudito o leyenda.
export interface CommunityLevel {
  key: string;
  name: string;
}

export interface CommunityUser extends RatingAuthor {
  level: CommunityLevel;
}

export interface CommunityReviewTitle {
  id: string;
  title: string;
  posterUrl: string | null;
  year: number | null;
  type: TitleType;
}

export interface CommunityReview {
  id: string;
  score: number | null;
  text: string; // si es larga, viene recortada a 280 caracteres y termina en "…"
  truncated: boolean;
  hasSpoilers: boolean;
  season: number | null; // null = el título completo
  createdAt: string;
  title: CommunityReviewTitle;
  author: CommunityUser;
}

export interface CommunityList {
  id: string;
  name: string;
  description: string | null;
  updatedAt: string;
  itemsCount: number; // títulos visibles
  posters: string[]; // hasta 4
  owner: ListOwner;
}

export interface CommunityCounts {
  watched: number; // títulos vistos
  reviews: number;
  lists: number; // públicas
}

export interface CommunityCritic extends CommunityUser {
  counts: CommunityCounts;
}

// Perfil público: sus reseñas y listas no repiten el autor ni el dueño (es este mismo usuario).
export interface CommunityProfile extends CommunityUser {
  memberSince: string | null;
  counts: CommunityCounts;
  reviews: Omit<CommunityReview, "author">[];
  lists: Omit<CommunityList, "owner">[];
}

// GET /inicio/comunidad: las 3 secciones del inicio en un solo pedido.
export interface CommunityHomeData {
  reviews: CommunityReview[];
  lists: CommunityList[];
  critics: CommunityCritic[];
}

export interface CommunityReviewsFilters {
  page: number;
  limit: number;
  type?: TitleType;
}

export interface CommunityListsFilters {
  page: number;
  limit: number;
}
