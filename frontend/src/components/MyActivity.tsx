// Pestañas del perfil (F4, F5; rehechas en F7 con DF41):
//   Perfil (actividad reciente) · Ya vi · Para ver · Me gusta (GET /calificaciones/mias con el filtro que toque y el
//   tipo, grilla de pósters con estrellas) · Listas (F5, GET /listas/mias, con "Nueva lista") · Reseñas
//   (GET /calificaciones?userId=, las reseñas públicas propias).
// El número de cada pestaña sale de GET /perfil/resumen (títulos distintos), NO del meta.total de /mias: ese cuenta
// calificaciones, y una serie calificada por temporada ocuparía varios lugares.
// La pestaña, el tipo y la página viven en la URL (?actividad=me-gusta&tipo=series&pagina=2): sobreviven al F5 y se
// pueden compartir. Sin ?actividad= es la pestaña Perfil.
import { skipToken } from "@reduxjs/toolkit/query";
import { useEffect, useRef } from "react";
import { Link, useSearchParams } from "react-router";
import { getErrorMessage } from "../lib/api";
import { TITLE_TYPES, TYPE_LABELS, TYPE_PLURAL_LABELS, type TitleType } from "../lib/titles";
import { useGetMyRatingsQuery, useGetReviewsQuery } from "../store/api";
import type { ProfileCounts } from "../types/profile";
import type { MyRatingsFilters, RatingView } from "../types/rating";
import { MyLists } from "./MyLists";
import { Pagination } from "./Pagination";
import { RecentActivity } from "./RecentActivity";
import { ReviewCard } from "./ReviewCard";
import { TITLE_GRID_CLASS, TitleCardSkeleton } from "./TitleCard";
import { TypeFilter } from "./TypeFilter";
import { Button } from "./ui/Button";
import { EmptyState } from "./ui/EmptyState";
import { ErrorState } from "./ui/ErrorState";
import { Poster } from "./ui/Poster";
import { Stars } from "./ui/Stars";

const PAGE_SIZE = 12;

type ActivityTab = "perfil" | "vistas" | "para-ver" | "me-gusta" | "listas" | "resenas";
type GridTab = "vistas" | "para-ver" | "me-gusta";

const TABS: { value: ActivityTab; label: string; count?: keyof ProfileCounts }[] = [
  { value: "perfil", label: "Perfil" },
  { value: "vistas", label: "Ya vi", count: "watched" },
  { value: "para-ver", label: "Para ver", count: "watchlist" },
  { value: "me-gusta", label: "Me gusta", count: "liked" },
  { value: "listas", label: "Listas", count: "lists" },
  { value: "resenas", label: "Reseñas", count: "reviews" },
];

// De cada pestaña de grilla: el filtro de /mias, cómo se llama en los mensajes y el texto cuando está vacía.
const GRID_TABS: Record<
  GridTab,
  { flags: Partial<MyRatingsFilters>; name: string; empty: string }
> = {
  vistas: {
    flags: { watched: true },
    name: "Ya vi",
    empty: 'Todavía no marcaste nada como "La vi".',
  },
  "para-ver": {
    flags: { watchlist: true },
    name: "Para ver",
    empty: 'Tu lista "Para ver" está vacía.',
  },
  "me-gusta": {
    flags: { liked: true },
    name: "Me gusta",
    empty: "Todavía no le diste Me gusta a ningún título.",
  },
};

const isGridTab = (tab: ActivityTab): tab is GridTab => tab in GRID_TABS;

const tabId = (value: ActivityTab) => `actividad-tab-${value}`;
const PANEL_ID = "actividad-panel";

const tabClass = (active: boolean) =>
  `flex items-center gap-2 rounded-t px-4 py-2.5 text-sm font-medium whitespace-nowrap transition ${
    active ? "border-b-2 border-gold text-gold" : "text-muted hover:bg-surface-2 hover:text-text"
  }`;

// Póster de una calificación propia: badge "T2" si es de una temporada, estrellas si tiene puntaje.
const ActivityCard = ({ rating }: { rating: RatingView }) => {
  if (!rating.title) return null;
  const { title } = rating;
  const badge =
    rating.season !== null ? `T${rating.season}` : title.type === "series" ? "SERIE" : undefined;
  return (
    <Link to={`/titulos/${title._id}`} className="group flex flex-col gap-2 rounded-[10px]">
      <Poster
        title={title.title}
        src={title.posterUrl ?? undefined}
        placeholder={TYPE_LABELS[title.type]}
        badge={badge}
        className="w-full ring-gold transition group-hover:ring-2"
      />
      <span className="line-clamp-2 text-sm font-semibold group-hover:text-gold">
        {title.title}
      </span>
      <span className="flex items-center gap-2 text-xs text-muted">
        {rating.score !== undefined ? (
          <Stars value={rating.score} size="sm" />
        ) : (
          <span>Sin puntaje</span>
        )}
        {rating.liked && (
          <span className="text-gold" aria-label="Te gusta">
            ♥
          </span>
        )}
      </span>
    </Link>
  );
};

interface MyActivityProps {
  userId: string;
  // Contadores del resumen (undefined mientras carga o si falló: las pestañas quedan sin número).
  counts?: ProfileCounts;
}

export const MyActivity = ({ userId, counts }: MyActivityProps) => {
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = TABS.find((item) => item.value === searchParams.get("actividad"))?.value ?? "perfil";
  const tipoParam = searchParams.get("tipo");
  const type = TITLE_TYPES.find((value) => value === tipoParam);
  const pageParam = Number(searchParams.get("pagina"));
  const page = Number.isInteger(pageParam) && pageParam >= 1 ? pageParam : 1;

  // Se conservan los demás parámetros de /perfil (ej.: ?error= de la vinculación de cuentas).
  const update = (changes: { actividad?: ActivityTab; tipo?: TitleType | null; pagina?: number }) =>
    setSearchParams((previous) => {
      const next = new URLSearchParams(previous);
      if (changes.actividad !== undefined) {
        if (changes.actividad === "perfil") next.delete("actividad");
        else next.set("actividad", changes.actividad);
        next.delete("pagina");
      }
      if (changes.tipo !== undefined) {
        if (changes.tipo === null) next.delete("tipo");
        else next.set("tipo", changes.tipo);
        next.delete("pagina");
      }
      if (changes.pagina !== undefined) {
        if (changes.pagina > 1) next.set("pagina", String(changes.pagina));
        else next.delete("pagina");
      }
      return next;
    });

  // Una sola de las consultas está activa: las otras reciben skipToken ("Listas" tiene la suya en MyLists y
  // "Perfil" la suya en RecentActivity).
  // refetchOnMountOrArgChange: son datos de quien está logueado; si cambia la cuenta, no se muestra la caché.
  const ratingsQuery = useGetMyRatingsQuery(
    isGridTab(tab) ? { page, limit: PAGE_SIZE, ...GRID_TABS[tab].flags, type } : skipToken,
    { refetchOnMountOrArgChange: true },
  );
  const reviewsQuery = useGetReviewsQuery(
    tab === "resenas" ? { userId, page, limit: PAGE_SIZE } : skipToken,
    { refetchOnMountOrArgChange: true },
  );
  const { data, isLoading, isFetching, error, refetch } =
    tab === "resenas" ? reviewsQuery : ratingsQuery;

  // En celular las pestañas scrollean de costado: la activa (ej.: "Listas" al volver de borrar una lista) se trae a
  // la vista moviendo solo la tira, sin scrollear la página.
  const tabListRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const list = tabListRef.current;
    const active = list?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (list && active) list.scrollLeft = active.offsetLeft - list.offsetLeft - 16;
  }, [tab]);

  const renderGridOrReviews = () => {
    if (isLoading) {
      return (
        <div className={TITLE_GRID_CLASS}>
          <p role="status" className="sr-only">
            Cargando tu actividad...
          </p>
          {Array.from({ length: 6 }, (_, index) => (
            <TitleCardSkeleton key={index} />
          ))}
        </div>
      );
    }
    if (error || !data) {
      return (
        <ErrorState
          title="No se pudo cargar tu actividad"
          message={getErrorMessage(error)}
          onRetry={refetch}
          retrying={isFetching}
        />
      );
    }
    if (data.data.length === 0) {
      if (isGridTab(tab) && type) {
        return (
          <EmptyState
            title={`No tenés ${TYPE_PLURAL_LABELS[type].toLowerCase()} en "${GRID_TABS[tab].name}"`}
            action={
              <Button variant="secondary" size="sm" onClick={() => update({ tipo: null })}>
                Ver todo
              </Button>
            }
          />
        );
      }
      return (
        <EmptyState
          title={isGridTab(tab) ? GRID_TABS[tab].empty : "Todavía no escribiste reseñas."}
          description={
            isGridTab(tab)
              ? "Entrá a cualquier título del catálogo y usá el panel de calificación."
              : "Contá qué te pareció un título desde su ficha."
          }
          action={
            <Link to="/titulos" className="text-sm text-gold underline">
              Ir al catálogo
            </Link>
          }
        />
      );
    }
    return (
      <>
        {tab === "resenas" ? (
          <>
            <p className="text-sm text-muted">
              Solo las reseñas públicas: las que oculta un moderador no aparecen acá.
            </p>
            <ul
              className={`flex flex-col gap-3 transition-opacity ${isFetching ? "opacity-60" : ""}`}
            >
              {data.data.map((review) => (
                <li key={review._id}>
                  <ReviewCard review={review} showTitle />
                </li>
              ))}
            </ul>
          </>
        ) : (
          <div
            className={`${TITLE_GRID_CLASS} transition-opacity ${isFetching ? "opacity-60" : ""}`}
          >
            {data.data.map((rating) => (
              <ActivityCard key={rating._id} rating={rating} />
            ))}
          </div>
        )}
        <Pagination
          page={data.meta.page}
          totalPages={data.meta.totalPages}
          onChange={(pagina) => update({ pagina })}
        />
      </>
    );
  };

  const renderContent = () => {
    if (tab === "perfil") {
      return (
        <RecentActivity
          watched={counts?.watched}
          onSeeAll={() => update({ actividad: "vistas" })}
        />
      );
    }
    if (tab === "listas")
      return <MyLists page={page} onPageChange={(pagina) => update({ pagina })} />;
    return renderGridOrReviews();
  };

  return (
    <section
      aria-label="Mi actividad"
      id="mi-actividad"
      className="flex scroll-mt-20 flex-col gap-4"
    >
      <div
        ref={tabListRef}
        role="tablist"
        aria-label="Mi actividad"
        className="flex gap-1 overflow-x-auto border-b border-border"
      >
        {TABS.map((item) => {
          const active = tab === item.value;
          const count = item.count && counts ? counts[item.count] : undefined;
          return (
            <button
              key={item.value}
              id={tabId(item.value)}
              type="button"
              role="tab"
              aria-selected={active}
              aria-controls={PANEL_ID}
              onClick={() => update({ actividad: item.value })}
              className={tabClass(active)}
            >
              {item.label}
              {count !== undefined && (
                <span className="rounded-full bg-surface-2 px-2 py-0.5 text-xs text-muted">
                  {count.toLocaleString("es-AR")}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div
        id={PANEL_ID}
        role="tabpanel"
        aria-labelledby={tabId(tab)}
        className="flex flex-col gap-4"
      >
        {isGridTab(tab) && (
          <TypeFilter value={type} onChange={(next) => update({ tipo: next ?? null })} />
        )}
        {renderContent()}
      </div>
    </section>
  );
};
