// RTK Query: estado del SERVIDOR. Cada endpoint genera un hook con caché incluida.
// Una sola API para todo /api (así lo recomienda RTK Query): inicio, Modo deslizar, títulos, TMDB, calificaciones,
// ¿Qué veo hoy?, listas, configuración, perfil y asistente.
import { createApi, type BaseQueryFn } from "@reduxjs/toolkit/query/react";
import type { AxiosRequestConfig } from "axios";
import { api as http, toApiError, type ApiError } from "../lib/api";
import type { QuizAnswers } from "../lib/quiz";
import type { TitleType } from "../lib/titles";
import type { ChatMessage, ChatReply } from "../types/agent";
import type { AuthProviders, AvatarUser } from "../types/auth";
import type {
  CommunityCritic,
  CommunityHomeData,
  CommunityList,
  CommunityListsFilters,
  CommunityProfile,
  CommunityReview,
  CommunityReviewsFilters,
} from "../types/community";
import type {
  HomeCarousel,
  HomeRecommended,
  HomeTitles,
  HomeTrending,
  QuizPick,
  SwipeDeck,
} from "../types/home";
import type {
  ListDetail,
  ListFilters,
  ListPayload,
  ListSummary,
  ModerationFilters,
  ModerationListRow,
  MyListsParams,
} from "../types/list";
import type {
  CreateRatingPayload,
  MyRatingsFilters,
  Rating,
  RatingPayload,
  RatingSummary,
  RatingView,
  ReviewFilters,
  UpdateRatingPayload,
} from "../types/rating";
import type {
  DiscoverQuery,
  ImportSummary,
  Paginated,
  Title,
  TitleFilterOptions,
  TitleFilters,
  TitleImageKind,
  TitlePayload,
  TmdbSearchParams,
  TmdbSearchResult,
} from "../types/title";
import type { ProfileSummary } from "../types/profile";
import type { RevokeSummary, Session } from "../types/session";

// Usa la misma instancia de axios (baseURL "/api"). El error se guarda como { status, message }: el mensaje
// listo para mostrar (getErrorMessage lo entiende) y el status para casos como el 404 del detalle.
const axiosBaseQuery: BaseQueryFn<AxiosRequestConfig, unknown, ApiError> = async (config) => {
  try {
    const { data } = await http.request(config);
    return { data };
  } catch (err) {
    return { error: toApiError(err) };
  }
};

export const cineboxApi = createApi({
  reducerPath: "cineboxApi",
  baseQuery: axiosBaseQuery,
  // Las queries "proveen" el tag y las mutations lo "invalidan" -> RTK Query vuelve a pedir solo.
  tagTypes: ["Titles", "TmdbSearch", "Ratings", "Lists", "Sessions"],
  endpoints: (build) => ({
    // Qué login social está habilitado (Google es opcional): decide si SocialLogin muestra su botón.
    getAuthProviders: build.query<AuthProviders, void>({
      query: () => ({ url: "/config" }),
    }),
    // Agrega email y contraseña a una cuenta social (POST /api/perfil/contrasena, 204 sin body).
    setPassword: build.mutation<void, { newPassword: string }>({
      query: (data) => ({ url: "/perfil/contrasena", method: "POST", data }),
    }),
    // Encabezado del perfil (F7, DF41): miembro desde, contadores y nivel. Depende de las calificaciones y de las
    // listas propias: las dos etiquetas lo actualizan solas al calificar, borrar o crear una lista.
    getProfileSummary: build.query<ProfileSummary, void>({
      query: () => ({ url: "/perfil/resumen" }),
      providesTags: ["Ratings", "Lists"],
    }),
    // Foto de perfil (F7, DF38): multipart con la imagen ya recortada en el campo "avatar". Devuelve el usuario
    // con la URL nueva. Invalida reseñas y listas para que el avatar nuevo aparezca también ahí (el header y el
    // perfil salen de useSession: el componente lo refresca).
    uploadAvatar: build.mutation<AvatarUser, FormData>({
      query: (data) => ({ url: "/perfil/avatar", method: "POST", data }),
      invalidatesTags: ["Ratings", "Lists"],
    }),
    deleteAvatar: build.mutation<void, void>({
      query: () => ({ url: "/perfil/avatar", method: "DELETE" }),
      invalidatesTags: ["Ratings", "Lists"],
    }),

    // ---- Inicio (/api/inicio, F9) ----
    // Una query por sección: cada una carga y falla sola. Los tags hacen que una baja del admin o una calificación
    // nueva se vean sin recargar.
    // El carrusel grande (DF47): los 6 estrenos populares, o las destacadas si el proveedor falla.
    getHomeReleases: build.query<HomeCarousel, void>({
      query: () => ({ url: "/inicio/estrenos" }),
      providesTags: ["Titles"],
    }),
    // "Tendencias de la semana" (DF46, DF48). Mismo formato que los estrenos.
    getTmdbTrending: build.query<HomeCarousel, void>({
      query: () => ({ url: "/inicio/tmdb-tendencias", params: { window: "week" } }),
      providesTags: ["Titles"],
    }),
    // Del usuario de la sesión (401 sin ella).
    getHomeRecommended: build.query<HomeRecommended, void>({
      query: () => ({ url: "/inicio/recomendados" }),
      providesTags: ["Titles", "Ratings"],
    }),
    getHomeTrending: build.query<HomeTrending, { type?: TitleType }>({
      query: (params) => ({ url: "/inicio/tendencias", params }),
      providesTags: ["Titles", "Ratings"],
    }),
    getHomePopular: build.query<HomeTitles, { type?: TitleType }>({
      query: (params) => ({ url: "/inicio/populares", params }),
      providesTags: ["Titles"],
    }),

    // ---- Comunidad (DF72, DF73): público y de solo lectura ----
    // Lo que se ve sale de reseñas, listas y calificaciones: las mismas etiquetas lo refrescan al cambiar algo.
    getCommunityReviews: build.query<Paginated<CommunityReview>, CommunityReviewsFilters>({
      query: (params) => ({ url: "/comunidad/resenas", params }),
      providesTags: ["Ratings"],
    }),
    getCommunityLists: build.query<Paginated<CommunityList>, CommunityListsFilters>({
      query: (params) => ({ url: "/comunidad/listas", params }),
      providesTags: ["Lists"],
    }),
    getCommunityCritics: build.query<{ data: CommunityCritic[] }, { limit: number }>({
      query: (params) => ({ url: "/comunidad/criticos", params }),
      providesTags: ["Ratings", "Lists"],
    }),
    getCommunityProfile: build.query<{ data: CommunityProfile }, string>({
      query: (id) => ({ url: `/comunidad/usuarios/${encodeURIComponent(id)}` }),
      providesTags: ["Ratings", "Lists"],
    }),
    // Las tres secciones del inicio en un solo pedido.
    getHomeCommunity: build.query<{ data: CommunityHomeData }, void>({
      query: () => ({ url: "/inicio/comunidad" }),
      providesTags: ["Ratings", "Lists"],
    }),

    // ---- Modo deslizar (F10, DF51 a DF53) ----
    // El próximo lote del usuario de la sesión. Sin tags a propósito: cada gesto es una calificación y, si el mazo
    // se volviera a pedir solo con cada una, se reordenaría mientras se usa. La página decide cuándo pedir más.
    // keepUnusedDataFor 0: al salir de la página no queda guardado un lote viejo. `exclude` viaja separado por comas.
    getDeck: build.query<SwipeDeck, { type: TitleType | "all"; exclude: string[] }>({
      query: ({ type, exclude }) => ({
        url: "/deslizar",
        params: { type, exclude: exclude.join(",") || undefined },
      }),
      keepUnusedDataFor: 0,
    }),

    // ---- ¿Qué veo hoy? (F10, DF54 y DF55) ----
    // `viewer` no viaja: separa la caché por persona (con sesión el resultado es otro). Sin la etiqueta "Ratings" a
    // propósito: marcar "Ya la vi" no cambia el título que se está mirando. Se guarda 10 minutos para que al volver
    // del detalle se vea lo mismo.
    getQuizPick: build.query<QuizPick, QuizAnswers & { exclude: string[]; viewer?: string }>({
      query: ({ type, mood, time, exclude }) => ({
        url: "/que-veo-hoy",
        params: { type, mood, time, exclude: exclude.join(",") || undefined },
      }),
      providesTags: ["Titles"],
      keepUnusedDataFor: 600,
    }),

    // ---- Títulos (/api/titulos) ----
    // Los filtros son el argumento: cada combinación queda en su propia entrada de caché.
    // axios omite los params undefined, así que solo viajan los filtros que están puestos.
    // `estado` (activas / inactivas / todas) solo lo respeta el backend si quien pide es admin.
    getTitles: build.query<Paginated<Title>, TitleFilters>({
      query: (filters) => ({ url: "/titulos", params: filters }),
      providesTags: ["Titles"],
    }),
    // Descubrir (DF56, DF57): el mismo listado con los filtros nuevos (varios géneros, años, plataforma y orden).
    getDiscoverTitles: build.query<Paginated<Title>, DiscoverQuery>({
      query: (params) => ({ url: "/titulos", params }),
      providesTags: ["Titles"],
    }),
    // Lo que hay para elegir en los filtros de Descubrir: géneros por tipo, rango de años y plataformas.
    getTitleFilterOptions: build.query<TitleFilterOptions, void>({
      query: () => ({ url: "/titulos/filtros" }),
      providesTags: ["Titles"],
    }),
    // GET /titulos/:id devuelve el título sin envelope (400 si el id es inválido, 404 si no existe o está inactivo).
    getTitleById: build.query<Title, string>({
      query: (id) => ({ url: `/titulos/${id}` }),
      providesTags: ["Titles"],
    }),
    createTitle: build.mutation<Title, TitlePayload>({
      query: (data) => ({ url: "/titulos", method: "POST", data }),
      invalidatesTags: ["Titles", "TmdbSearch"],
    }),
    // PUT (objeto completo): el formulario manda lo suyo más lo que no edita (elenco, temporadas, plataformas),
    // así se puede borrar un póster o una sinopsis sin perder los datos de TMDB.
    // También invalida "Lists": las listas muestran el nombre y el póster del título.
    updateTitle: build.mutation<Title, { id: string; data: TitlePayload }>({
      query: ({ id, data }) => ({ url: `/titulos/${id}`, method: "PUT", data }),
      invalidatesTags: ["Titles", "Lists"],
    }),
    // Póster y fondo de un título manual (F7, DF39): multipart con el archivo en el campo "imagen" (el backend lo
    // recorta con sharp a 500×750 o 1280×720 y lo sube a R2). `kind` arma la ruta: /titulos/:id/poster|backdrop.
    // Devuelve el título con la URL nueva. Invalida "Titles" (catálogo, home, destacados y detalle), "Lists" y
    // "Ratings": las listas y las reseñas muestran el póster del título.
    uploadTitleImage: build.mutation<Title, { id: string; kind: TitleImageKind; data: FormData }>({
      query: ({ id, kind, data }) => ({ url: `/titulos/${id}/${kind}`, method: "PUT", data }),
      invalidatesTags: ["Titles", "Lists", "Ratings"],
    }),
    // DELETE /titulos/:id/poster|backdrop: deja la imagen sin valor (204 sin body).
    deleteTitleImage: build.mutation<void, { id: string; kind: TitleImageKind }>({
      query: ({ id, kind }) => ({ url: `/titulos/${id}/${kind}`, method: "DELETE" }),
      invalidatesTags: ["Titles", "Lists", "Ratings"],
    }),
    // PATCH parcial solo con { featured }: destacar o quitar el destacado desde la tabla.
    setFeatured: build.mutation<Title, { id: string; featured: boolean }>({
      query: ({ id, featured }) => ({ url: `/titulos/${id}`, method: "PATCH", data: { featured } }),
      invalidatesTags: ["Titles"],
    }),
    // Bajas (DF27). Las tres invalidan "Titles": se vuelven a pedir el panel, el catálogo y el detalle. Y "Lists":
    // un título dado de baja deja de mostrarse en las listas y vuelve al restaurarlo.
    // DELETE /:id = baja lógica (200 con el título inactivo, restaurable).
    deleteTitle: build.mutation<Title, string>({
      query: (id) => ({ url: `/titulos/${id}`, method: "DELETE" }),
      invalidatesTags: ["Titles", "TmdbSearch", "Lists"],
    }),
    // DELETE /:id?permanente=true = baja física (204 sin body).
    // También invalida "Ratings": la baja física de un título se lleva sus calificaciones (y lo saca de las listas).
    deleteTitlePermanently: build.mutation<void, string>({
      query: (id) => ({ url: `/titulos/${id}`, method: "DELETE", params: { permanente: true } }),
      invalidatesTags: ["Titles", "TmdbSearch", "Ratings", "Lists"],
    }),
    // PATCH /:id/restaurar = deshace la baja lógica (200 con el título activo).
    restoreTitle: build.mutation<Title, string>({
      query: (id) => ({ url: `/titulos/${id}/restaurar`, method: "PATCH" }),
      invalidatesTags: ["Titles", "TmdbSearch", "Lists"],
    }),

    // ---- Calificaciones (/api/calificaciones, F4) ----
    // Todas las lecturas proveen "Ratings" y todas las escrituras lo invalidan: al guardar o borrar se
    // actualizan solos el resumen, las reseñas del detalle, "Mi actividad" y el panel de moderación.
    // Reseñas públicas (solo las que tienen texto). `estado` solo lo respeta el backend si quien pide es admin.
    getReviews: build.query<Paginated<RatingView>, ReviewFilters>({
      query: (params) => ({ url: "/calificaciones", params }),
      providesTags: ["Ratings"],
    }),
    // Las del usuario logueado (Mi actividad).
    getMyRatings: build.query<Paginated<RatingView>, MyRatingsFilters>({
      query: (params) => ({ url: "/calificaciones/mias", params }),
      providesTags: ["Ratings"],
    }),
    // Resumen de la comunidad de un título (o de una temporada) + `mia` si hay sesión.
    getRatingSummary: build.query<RatingSummary, { titleId: string; season: number | null }>({
      query: ({ titleId, season }) => ({
        url: `/calificaciones/titulo/${titleId}/resumen`,
        params: season === null ? {} : { season },
      }),
      providesTags: ["Ratings"],
    }),
    // Una calificación por id (el panel de admin la abre para editarla). 404 si no existe.
    getRatingById: build.query<RatingView, string>({
      query: (id) => ({ url: `/calificaciones/${id}` }),
      providesTags: ["Ratings"],
    }),
    // POST (DF59): crea la propia, siempre a nombre de quien pide (también el admin). 409 si ya existe la de ese título
    // y temporada: el formulario del admin lo muestra y ofrece editarla. El front público usa el upsert de abajo.
    createRating: build.mutation<RatingView, CreateRatingPayload>({
      query: (data) => ({ url: "/calificaciones", method: "POST", data }),
      invalidatesTags: ["Ratings"],
    }),
    // PUT = upsert de la propia: 201 si la crea, 200 si la actualiza (por título y temporada).
    upsertRating: build.mutation<RatingView, { titleId: string; data: RatingPayload }>({
      query: ({ titleId, data }) => ({
        url: `/calificaciones/titulo/${titleId}`,
        method: "PUT",
        data,
      }),
      invalidatesTags: ["Ratings"],
    }),
    // PATCH: el dueño, o un admin sobre cualquiera (DF59). Con titleId y/o season la mueve a otro título (DF61).
    updateRating: build.mutation<RatingView, { id: string; data: UpdateRatingPayload }>({
      query: ({ id, data }) => ({ url: `/calificaciones/${id}`, method: "PATCH", data }),
      invalidatesTags: ["Ratings"],
    }),
    // DELETE: el dueño la borra para siempre (204); el admin sobre una ajena la oculta (200 con la calificación)
    // o, con permanente, la borra (204).
    deleteRating: build.mutation<Rating | null, { id: string; permanente?: boolean }>({
      query: ({ id, permanente }) => ({
        url: `/calificaciones/${id}`,
        method: "DELETE",
        params: permanente ? { permanente: true } : undefined,
      }),
      invalidatesTags: ["Ratings"],
    }),
    restoreRating: build.mutation<RatingView, string>({
      query: (id) => ({ url: `/calificaciones/${id}/restaurar`, method: "PATCH" }),
      invalidatesTags: ["Ratings"],
    }),

    // ---- Listas (/api/listas, F5) ----
    // Mismo criterio que calificaciones: todas las lecturas proveen "Lists" y todas las escrituras lo invalidan
    // (se actualizan solos el detalle, /listas, "Mis listas", el modal "Agregar a lista" y el panel).
    // Sin estado: solo públicas y activas, para todos los roles (DF34).
    getLists: build.query<Paginated<ListSummary>, ListFilters>({
      query: (params) => ({ url: "/listas", params }),
      providesTags: ["Lists"],
    }),
    // Moderación (/admin/listas): con estado, el admin ve también las privadas; las ajenas, con lo mínimo (DF35).
    getModerationLists: build.query<Paginated<ModerationListRow>, ModerationFilters>({
      query: (params) => ({ url: "/listas", params }),
      providesTags: ["Lists"],
    }),
    // Las del usuario logueado; con `contiene` cada una dice si ya tiene ese título.
    getMyLists: build.query<Paginated<ListSummary>, MyListsParams>({
      query: (params) => ({ url: "/listas/mias", params }),
      providesTags: ["Lists"],
    }),
    // 404 si no existe o es privada / oculta y no es de quien pide (ni es admin).
    getListById: build.query<ListDetail, string>({
      query: (id) => ({ url: `/listas/${id}` }),
      providesTags: ["Lists"],
    }),
    createList: build.mutation<ListDetail, ListPayload>({
      query: (data) => ({ url: "/listas", method: "POST", data }),
      invalidatesTags: ["Lists"],
    }),
    // El dueño, o un admin sobre una lista PÚBLICA ajena (DF59): nombre, descripción y visibilidad.
    updateList: build.mutation<ListDetail, { id: string; data: Omit<ListPayload, "items"> }>({
      query: ({ id, data }) => ({ url: `/listas/${id}`, method: "PATCH", data }),
      invalidatesTags: ["Lists"],
    }),
    // DELETE: el dueño la borra para siempre (204); el admin sobre una ajena la oculta (200 con la lista) o, con
    // permanente, la borra (204).
    deleteList: build.mutation<ListDetail | null, { id: string; permanente?: boolean }>({
      query: ({ id, permanente }) => ({
        url: `/listas/${id}`,
        method: "DELETE",
        params: permanente ? { permanente: true } : undefined,
      }),
      invalidatesTags: ["Lists"],
    }),
    restoreList: build.mutation<ListDetail, string>({
      query: (id) => ({ url: `/listas/${id}/restaurar`, method: "PATCH" }),
      invalidatesTags: ["Lists"],
    }),
    // Títulos de la lista (el dueño, o un admin sobre una pública ajena). Agregar va al final; 400 si ya estaba.
    addListItem: build.mutation<ListDetail, { id: string; titleId: string; note?: string }>({
      query: ({ id, titleId, note }) => ({
        url: `/listas/${id}/items`,
        method: "POST",
        data: note ? { titleId, note } : { titleId },
      }),
      invalidatesTags: ["Lists"],
    }),
    removeListItem: build.mutation<ListDetail, { id: string; titleId: string }>({
      query: ({ id, titleId }) => ({ url: `/listas/${id}/items/${titleId}`, method: "DELETE" }),
      invalidatesTags: ["Lists"],
    }),
    // Los mismos títulos que se ven en la lista, en el orden nuevo.
    reorderListItems: build.mutation<ListDetail, { id: string; titleIds: string[] }>({
      query: ({ id, titleIds }) => ({
        url: `/listas/${id}/items/orden`,
        method: "PUT",
        data: { titleIds },
      }),
      invalidatesTags: ["Lists"],
    }),

    // ---- Asistente (F8, DF43) ----
    // El historial lo manda quien pregunta: el backend no guarda conversaciones. No invalida nada (solo lee).
    sendChat: build.mutation<ChatReply, { messages: ChatMessage[] }>({
      query: (data) => ({ url: "/agente/chat", method: "POST", data }),
    }),

    // ---- TMDB ----
    // Búsqueda en TMDB (pública). Cada resultado trae localId si ya está en el catálogo.
    searchTmdb: build.query<Paginated<TmdbSearchResult>, TmdbSearchParams>({
      query: (params) => ({ url: "/tmdb/buscar", params }),
      providesTags: ["TmdbSearch"],
    }),
    // GET /titulos/tmdb/:type/:tmdbId: trae el título de TMDB y lo guarda (201) o devuelve el que ya estaba (200).
    // Es una mutation (aunque sea GET) porque puede crear un título y no tiene sentido cachearlo.
    openTmdbTitle: build.mutation<Title, { type: TitleType; tmdbId: number }>({
      query: ({ type, tmdbId }) => ({ url: `/titulos/tmdb/${type}/${tmdbId}`, method: "GET" }),
      invalidatesTags: ["Titles", "TmdbSearch"],
    }),
    // POST /tmdb/importar (admin): importa las más populares y devuelve el resumen.
    importFromTmdb: build.mutation<ImportSummary, { movies: number; series: number }>({
      query: (data) => ({ url: "/tmdb/importar", method: "POST", data }),
      invalidatesTags: ["Titles", "TmdbSearch"],
    }),

    // ---- Sesiones (F6, DF37) ----
    // Las propias (la actual primero). Cerrar una o todas invalida "Sessions" y la lista se vuelve a pedir.
    getMySessions: build.query<Session[], void>({
      query: () => ({ url: "/sesiones" }),
      transformResponse: (response: { data: Session[] }) => response.data,
      providesTags: ["Sessions"],
    }),
    // 400 si es la actual (para eso está "Cerrar sesión"), 404 si ya no existe.
    revokeMySession: build.mutation<void, string>({
      query: (id) => ({ url: `/sesiones/${id}`, method: "DELETE" }),
      invalidatesTags: ["Sessions"],
    }),
    revokeMyOtherSessions: build.mutation<RevokeSummary, void>({
      query: () => ({ url: "/sesiones/otras", method: "DELETE" }),
      invalidatesTags: ["Sessions"],
    }),
    // Las de otro usuario (admin y superadmin; el admin solo sobre rol "user", DF17).
    getUserSessions: build.query<Session[], string>({
      query: (userId) => ({ url: `/sesiones/usuario/${userId}` }),
      transformResponse: (response: { data: Session[] }) => response.data,
      providesTags: ["Sessions"],
    }),
    revokeUserSession: build.mutation<void, { userId: string; sessionId: string }>({
      query: ({ userId, sessionId }) => ({
        url: `/sesiones/usuario/${userId}/${sessionId}`,
        method: "DELETE",
      }),
      invalidatesTags: ["Sessions"],
    }),
    // Todas las de ese usuario (si es uno mismo, menos la actual).
    revokeAllUserSessions: build.mutation<RevokeSummary, string>({
      query: (userId) => ({ url: `/sesiones/usuario/${userId}`, method: "DELETE" }),
      invalidatesTags: ["Sessions"],
    }),
  }),
});

export const {
  useGetAuthProvidersQuery,
  useSetPasswordMutation,
  useGetProfileSummaryQuery,
  useUploadAvatarMutation,
  useDeleteAvatarMutation,
  useGetHomeReleasesQuery,
  useGetTmdbTrendingQuery,
  useGetHomeRecommendedQuery,
  useGetHomeTrendingQuery,
  useGetHomePopularQuery,
  useGetDeckQuery,
  useGetQuizPickQuery,
  useGetTitlesQuery,
  useGetDiscoverTitlesQuery,
  useGetTitleFilterOptionsQuery,
  useGetTitleByIdQuery,
  useLazyGetTitleByIdQuery,
  useCreateTitleMutation,
  useUpdateTitleMutation,
  useUploadTitleImageMutation,
  useDeleteTitleImageMutation,
  useSetFeaturedMutation,
  useDeleteTitleMutation,
  useDeleteTitlePermanentlyMutation,
  useRestoreTitleMutation,
  useSearchTmdbQuery,
  useOpenTmdbTitleMutation,
  useImportFromTmdbMutation,
  useGetReviewsQuery,
  useGetMyRatingsQuery,
  useGetRatingSummaryQuery,
  useLazyGetMyRatingsQuery,
  useLazyGetRatingByIdQuery,
  useCreateRatingMutation,
  useUpsertRatingMutation,
  useUpdateRatingMutation,
  useDeleteRatingMutation,
  useRestoreRatingMutation,
  useGetListsQuery,
  useGetCommunityReviewsQuery,
  useGetCommunityListsQuery,
  useGetCommunityCriticsQuery,
  useGetCommunityProfileQuery,
  useGetHomeCommunityQuery,
  useGetModerationListsQuery,
  useGetMyListsQuery,
  useGetListByIdQuery,
  useCreateListMutation,
  useUpdateListMutation,
  useDeleteListMutation,
  useRestoreListMutation,
  useAddListItemMutation,
  useRemoveListItemMutation,
  useReorderListItemsMutation,
  useGetMySessionsQuery,
  useRevokeMySessionMutation,
  useRevokeMyOtherSessionsMutation,
  useGetUserSessionsQuery,
  useRevokeUserSessionMutation,
  useRevokeAllUserSessionsMutation,
} = cineboxApi;
