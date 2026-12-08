// Misma forma que GET /api/perfil/resumen (backend: services/profile.service.ts, F7, DF41).
export interface ProfileCounts {
  watched: number; // títulos vistos (distintos: una serie con varias temporadas vistas cuenta una vez)
  watchlist: number; // títulos en "Para ver"
  liked: number; // títulos con "Me gusta"
  reviews: number; // reseñas públicas
  lists: number; // listas propias, públicas y privadas
}

export interface ProfileLevel {
  key: string; // espectador, espectador-curioso, aficionado, entusiasta, critico, experto, cinefilo... (DF77)
  name: string;
  points: number; // títulos vistos
  from: number; // piso del nivel actual
  next: { key: string; name: string; at: number } | null; // null en el último nivel
  percent: number; // 0–100: avance dentro del nivel actual hacia el siguiente
}

export interface ProfileSummary {
  memberSince: string | null; // ISO
  counts: ProfileCounts;
  level: ProfileLevel;
}
