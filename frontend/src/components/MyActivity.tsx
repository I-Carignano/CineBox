// "Mi actividad" del perfil: pestañas Vistas / Me gusta / Para ver (GET /calificaciones/mias con el filtro que
// toque, grilla de pósters con estrellas), Reseñas (GET /calificaciones?userId=, las reseñas públicas propias) y
// Mis listas (F5, GET /listas/mias, con "Nueva lista").
// La pestaña y la página viven en la URL (?actividad=me-gusta&pagina=2): sobreviven al F5 y se pueden compartir.
import { skipToken } from "@reduxjs/toolkit/query";
import { useEffect, useRef } from "react";
import { Link, useSearchParams } from "react-router";
import { getErrorMessage } from "../lib/api";
import { TYPE_LABELS } from "../lib/titles";
import { useGetMyRatingsQuery, useGetReviewsQuery } from "../store/api";
import type { MyRatingsFilters, RatingView } from "../types/rating";
import { MyLists } from "./MyLists";
import { Pagination } from "./Pagination";
import { ReviewCard } from "./ReviewCard";
import { TITLE_GRID_CLASS, TitleCardSkeleton } from "./TitleCard";
import { EmptyState } from "./ui/EmptyState";
import { ErrorState } from "./ui/ErrorState";
import { Poster } from "./ui/Poster";
import { Stars } from "./ui/Stars";

const PAGE_SIZE = 12;

type ActivityTab = "vistas" | "me-gusta" | "para-ver" | "resenas" | "listas";

const TABS: { value: ActivityTab; label: string; empty: string }[] = [
  { value: "vistas", label: "Vistas", empty: 'Todavía no marcaste nada como "La vi".' },
  { value: "me-gusta", label: "Me gusta", empty: "Todavía no le diste Me gusta a ningún título." },
  { value: "para-ver", label: "Para ver", empty: 'Tu lista "Para ver" está vacía.' },
  { value: "resenas", label: "Reseñas", empty: "Todavía no escribiste reseñas." },
  { value: "listas", label: "Mis listas", empty: "Todavía no armaste ninguna lista." },
];

// Filtro de /mias para cada pestaña de grilla.
const FLAGS: Record<Exclude<ActivityTab, "resenas" | "listas">, Partial<MyRatingsFilters>> = {
  vistas: { watched: true },
  "me-gusta": { liked: true },
  "para-ver": { watchlist: true },
};

const tabClass = (active: boolean) =>
  `rounded-t px-4 py-2 text-sm font-medium whitespace-nowrap transition ${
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
}

export const MyActivity = ({ userId }: MyActivityProps) => {
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = TABS.find((item) => item.value === searchParams.get("actividad"))?.value ?? "vistas";
  const pageParam = Number(searchParams.get("pagina"));
  const page = Number.isInteger(pageParam) && pageParam >= 1 ? pageParam : 1;

  // Se conservan los demás parámetros de /perfil (ej.: ?error= de la vinculación de cuentas).
  const update = (changes: { actividad?: ActivityTab; pagina?: number }) =>
    setSearchParams((previous) => {
      const next = new URLSearchParams(previous);
      if (changes.actividad !== undefined) {
        if (changes.actividad === "vistas") next.delete("actividad");
        else next.set("actividad", changes.actividad);
        next.delete("pagina");
      }
      if (changes.pagina !== undefined) {
        if (changes.pagina > 1) next.set("pagina", String(changes.pagina));
        else next.delete("pagina");
      }
      return next;
    });

  // Una sola de las consultas está activa: las otras reciben skipToken ("Mis listas" tiene la suya en MyLists).
  // refetchOnMountOrArgChange: son datos de quien está logueado; si cambia la cuenta, no se muestra la caché.
  const ratingsQuery = useGetMyRatingsQuery(
    tab === "resenas" || tab === "listas" ? skipToken : { page, limit: PAGE_SIZE, ...FLAGS[tab] },
    { refetchOnMountOrArgChange: true },
  );
  const reviewsQuery = useGetReviewsQuery(
    tab === "resenas" ? { userId, page, limit: PAGE_SIZE } : skipToken,
    {
      refetchOnMountOrArgChange: true,
    },
  );
  const { data, isLoading, isFetching, error, refetch } =
    tab === "resenas" ? reviewsQuery : ratingsQuery;
  const current = TABS.find((item) => item.value === tab)!;

  // En celular las pestañas scrollean de costado: la activa (ej.: "Mis listas" al volver de borrar una lista)
  // se trae a la vista moviendo solo la tira, sin scrollear la página.
  const tabListRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const list = tabListRef.current;
    const active = list?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (list && active) list.scrollLeft = active.offsetLeft - list.offsetLeft - 16;
  }, [tab]);

  const renderContent = () => {
    if (tab === "listas")
      return <MyLists page={page} onPageChange={(pagina) => update({ pagina })} />;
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
      return (
        <EmptyState
          title={current.empty}
          description="Entrá a cualquier título del catálogo y usá el panel de calificación."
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
          <ul
            className={`flex flex-col gap-3 transition-opacity ${isFetching ? "opacity-60" : ""}`}
          >
            {data.data.map((review) => (
              <li key={review._id}>
                <ReviewCard review={review} showTitle />
              </li>
            ))}
          </ul>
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

  return (
    <section
      aria-labelledby="mi-actividad"
      className="flex flex-col gap-4 rounded-xl border border-border bg-surface p-4 shadow-sm sm:p-6"
    >
      <h2 id="mi-actividad" className="text-xl font-semibold">
        Mi actividad
      </h2>
      <div
        ref={tabListRef}
        role="tablist"
        aria-label="Mi actividad"
        className="flex gap-1 overflow-x-auto border-b border-border"
      >
        {TABS.map((item) => (
          <button
            key={item.value}
            type="button"
            role="tab"
            aria-selected={tab === item.value}
            onClick={() => update({ actividad: item.value })}
            className={tabClass(tab === item.value)}
          >
            {item.label}
          </button>
        ))}
      </div>
      {tab !== "listas" && data && data.meta.total > 0 && (
        <p className="text-sm text-muted">
          {data.meta.total} {data.meta.total === 1 ? "título" : "títulos"}
          {tab === "resenas" &&
            " (solo las reseñas públicas: las que oculta un moderador no aparecen acá)"}
        </p>
      )}
      {renderContent()}
    </section>
  );
};
