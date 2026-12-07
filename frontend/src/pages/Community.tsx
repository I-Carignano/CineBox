// Page "/comunidad" (DF73), pública: lo que hace la gente de CineBox, sin escribir nada. Tres pestañas con los datos
// de /api/comunidad: ranking de críticos (top 20, la pestaña por defecto), listas destacadas (las mismas cards de
// /listas, paginadas) y reseñas recientes (con filtro Todo / Películas / Series y paginación numerada). La pestaña, la página y el tipo
// viven en la URL (?tab=resenas&page=2&type=series): se comparte y "Volver" deja todo como estaba.
// Las pestañas siguen el patrón WAI-ARIA (tablist / tab / tabpanel, flechas para moverse) y en celular scrollean
// de costado si no entran.
import { useEffect, useId, useRef, type KeyboardEvent } from "react";
import { useLocation, useNavigationType, useSearchParams } from "react-router";
import { CommunityCritics, CommunityCriticsSkeleton } from "../components/CommunityCritics";
import { CommunityReviewCard, CommunityReviewSkeleton } from "../components/CommunityReviewCard";
import { LIST_GRID_CLASS, ListCard, ListCardSkeleton } from "../components/ListCard";
import { NumberedPagination } from "../components/NumberedPagination";
import { TypeFilter } from "../components/TypeFilter";
import { EmptyState } from "../components/ui/EmptyState";
import { ErrorState } from "../components/ui/ErrorState";
import { ListIcon, StarIcon, UsersIcon } from "../components/ui/icons";
import { getErrorMessage } from "../lib/api";
import {
  COMMUNITY_TABS,
  CRITICS_LIMIT,
  LISTS_PAGE_SIZE,
  REVIEWS_PAGE_SIZE,
  toListSummary,
  toTab,
  type CommunityTab,
} from "../lib/community";
import { TITLE_TYPES, type TitleType } from "../lib/titles";
import {
  useGetCommunityCriticsQuery,
  useGetCommunityListsQuery,
  useGetCommunityReviewsQuery,
} from "../store/api";

const toPage = (value: string | null): number => {
  const page = Number(value);
  return Number.isInteger(page) && page >= 1 ? page : 1;
};
const toType = (value: string | null): TitleType | undefined =>
  TITLE_TYPES.find((type) => type === value);

const REVIEWS_GRID_CLASS = "grid grid-cols-1 gap-4 lg:grid-cols-2";

// Cada pestaña tiene su id y el panel lo nombra: así un lector de pantalla las une.
const tabId = (base: string, tab: CommunityTab) => `${base}-tab-${tab}`;
const panelId = (base: string, tab: CommunityTab) => `${base}-panel-${tab}`;

const tabClass = (active: boolean) =>
  `shrink-0 rounded-t px-4 py-2.5 text-sm font-medium whitespace-nowrap transition ${
    active ? "border-b-2 border-gold text-gold" : "text-muted hover:bg-surface-2 hover:text-text"
  }`;

export const Community = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const navigationType = useNavigationType();
  const from = `${location.pathname}${location.search}`;
  const base = useId();
  const tab = toTab(searchParams.get("tab"));
  const page = toPage(searchParams.get("page"));
  const type = toType(searchParams.get("type"));
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  // Cada cambio suma una entrada al historial ("Volver" deshace el último), salvo que se corrija una página que no
  // existe. Cambiar de pestaña o de tipo vuelve a la página 1. Lo que vale el valor por defecto no va en la URL.
  const update = (
    changes: { tab?: CommunityTab; page?: number; type?: TitleType | null },
    replace = false,
  ) => {
    const nextTab = changes.tab ?? tab;
    const nextType =
      "type" in changes ? (changes.type ?? undefined) : changes.tab ? undefined : type;
    const resets = changes.tab !== undefined || "type" in changes;
    const nextPage = changes.page ?? (resets ? 1 : page);
    const next = new URLSearchParams({ tab: nextTab });
    if (nextPage > 1 && nextTab !== "criticos") next.set("page", String(nextPage));
    if (nextType && nextTab === "resenas") next.set("type", nextType);
    setSearchParams(next, { replace });
  };

  // Al cambiar de pestaña o de página, volver arriba. Con "atrás" no: ahí se recupera donde se estaba.
  useEffect(() => {
    if (navigationType !== "POP") window.scrollTo({ top: 0 });
    // Solo cuando cambia la pestaña o la página.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, page]);

  const moveTab = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const last = COMMUNITY_TABS.length - 1;
    const target =
      event.key === "ArrowRight"
        ? index === last
          ? 0
          : index + 1
        : event.key === "ArrowLeft"
          ? index === 0
            ? last
            : index - 1
          : event.key === "Home"
            ? 0
            : event.key === "End"
              ? last
              : null;
    if (target === null) return;
    event.preventDefault();
    const next = COMMUNITY_TABS[target].value;
    update({ tab: next });
    tabRefs.current[next]?.focus();
  };

  return (
    <section className="flex flex-col gap-5">
      <header className="flex items-start gap-3">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-gold-soft text-gold">
          <UsersIcon className="size-6" />
        </span>
        <div>
          <h1 className="text-2xl font-semibold">Comunidad</h1>
          <p className="mt-1 text-sm text-muted">
            Quién es quién en CineBox, lo que arma y lo que opina la gente: el ranking de críticos,
            las listas destacadas y las reseñas recientes.
          </p>
        </div>
      </header>

      {/* Scroll de costado en celular: las tres pestañas no entran en 375 px. */}
      <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        <div
          role="tablist"
          aria-label="Secciones de la comunidad"
          className="flex min-w-max gap-1 border-b border-border"
        >
          {COMMUNITY_TABS.map((item, index) => (
            <button
              key={item.value}
              ref={(element) => {
                tabRefs.current[item.value] = element;
              }}
              id={tabId(base, item.value)}
              type="button"
              role="tab"
              aria-selected={tab === item.value}
              aria-controls={panelId(base, item.value)}
              tabIndex={tab === item.value ? 0 : -1}
              onClick={() => update({ tab: item.value })}
              onKeyDown={(event) => moveTab(event, index)}
              className={tabClass(tab === item.value)}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div
        role="tabpanel"
        id={panelId(base, tab)}
        aria-labelledby={tabId(base, tab)}
        className="flex flex-col gap-5"
      >
        {tab === "resenas" && (
          <ReviewsTab
            page={page}
            type={type}
            from={from}
            onPage={(next, replace) => update({ page: next }, replace)}
            onType={(next) => update({ type: next ?? null })}
          />
        )}
        {tab === "listas" && (
          <ListsTab page={page} onPage={(next, replace) => update({ page: next }, replace)} />
        )}
        {tab === "criticos" && <CriticsTab />}
      </div>
    </section>
  );
};

// Una página que no existe (?page=999): el backend contesta bien pero vacío; se corrige a la última que hay.
type PageHandler = (page: number, replace?: boolean) => void;

const useClampPage = (page: number, totalPages: number | undefined, onPage: PageHandler) => {
  useEffect(() => {
    if (totalPages && page > totalPages) onPage(totalPages, true);
    // Solo cuando llegan los datos de esa página.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [totalPages, page]);
};

interface ReviewsTabProps {
  page: number;
  type: TitleType | undefined;
  from: string;
  onPage: PageHandler;
  onType: (type: TitleType | undefined) => void;
}

const ReviewsTab = ({ page, type, from, onPage, onType }: ReviewsTabProps) => {
  // `data` conserva la página anterior mientras llega la nueva (no parpadea); `currentData` es solo la de ahora.
  const { data, currentData, isLoading, isFetching, error, refetch } = useGetCommunityReviewsQuery({
    page,
    limit: REVIEWS_PAGE_SIZE,
    type,
  });
  useClampPage(
    page,
    currentData?.data.length === 0 ? currentData.meta.totalPages : undefined,
    onPage,
  );

  const renderContent = () => {
    if (isLoading) {
      return (
        <div className={REVIEWS_GRID_CLASS}>
          <p role="status" className="sr-only">
            Cargando reseñas...
          </p>
          {Array.from({ length: 6 }, (_, index) => (
            <CommunityReviewSkeleton key={index} />
          ))}
        </div>
      );
    }
    if (error || !data) {
      return (
        <ErrorState
          title="No se pudieron cargar las reseñas"
          message={getErrorMessage(error)}
          onRetry={refetch}
          retrying={isFetching}
        />
      );
    }
    if (data.meta.total === 0) {
      return (
        <EmptyState
          icon={<StarIcon className="size-6" />}
          title={
            type
              ? "Todavía no hay reseñas de este tipo."
              : "Todavía no hay reseñas de la comunidad."
          }
          description="Escribí la tuya desde el detalle de cualquier título y va a aparecer acá."
          action={
            type ? (
              <button
                type="button"
                onClick={() => onType(undefined)}
                className="text-sm text-gold underline"
              >
                Ver todas las reseñas
              </button>
            ) : undefined
          }
        />
      );
    }
    return (
      <>
        <div
          className={`${REVIEWS_GRID_CLASS} transition-opacity ${isFetching ? "opacity-60" : ""}`}
        >
          {data.data.map((review) => (
            <CommunityReviewCard key={review.id} review={review} from={from} />
          ))}
        </div>
        <NumberedPagination
          page={data.meta.page}
          totalPages={data.meta.totalPages}
          total={data.meta.total}
          limit={data.meta.limit}
          onChange={(next) => onPage(next)}
        />
      </>
    );
  };

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <TypeFilter value={type} onChange={onType} label="Tipo de título" />
        {data && data.meta.total > 0 && (
          <p className="text-sm text-muted">
            {data.meta.total.toLocaleString("es-AR")} {data.meta.total === 1 ? "reseña" : "reseñas"}
          </p>
        )}
      </div>
      {renderContent()}
    </>
  );
};

const ListsTab = ({ page, onPage }: { page: number; onPage: PageHandler }) => {
  const { data, currentData, isLoading, isFetching, error, refetch } = useGetCommunityListsQuery({
    page,
    limit: LISTS_PAGE_SIZE,
  });
  useClampPage(
    page,
    currentData?.data.length === 0 ? currentData.meta.totalPages : undefined,
    onPage,
  );

  if (isLoading) {
    return (
      <div className={LIST_GRID_CLASS}>
        <p role="status" className="sr-only">
          Cargando listas...
        </p>
        {Array.from({ length: 8 }, (_, index) => (
          <ListCardSkeleton key={index} />
        ))}
      </div>
    );
  }
  if (error || !data) {
    return (
      <ErrorState
        title="No se pudieron cargar las listas"
        message={getErrorMessage(error)}
        onRetry={refetch}
        retrying={isFetching}
      />
    );
  }
  if (data.meta.total === 0) {
    return (
      <EmptyState
        icon={<ListIcon className="size-6" />}
        title="Todavía no hay listas destacadas."
        description='Armá la primera desde el detalle de cualquier título con "Agregar a lista".'
      />
    );
  }
  return (
    <>
      <div className={`${LIST_GRID_CLASS} transition-opacity ${isFetching ? "opacity-60" : ""}`}>
        {data.data.map((list) => (
          <ListCard key={list.id} list={toListSummary(list, list.owner)} />
        ))}
      </div>
      <NumberedPagination
        page={data.meta.page}
        totalPages={data.meta.totalPages}
        total={data.meta.total}
        limit={data.meta.limit}
        onChange={(next) => onPage(next)}
      />
    </>
  );
};

const CriticsTab = () => {
  const { data, isLoading, isFetching, error, refetch } = useGetCommunityCriticsQuery({
    limit: CRITICS_LIMIT,
  });

  if (isLoading) {
    return (
      <>
        <p role="status" className="sr-only">
          Cargando el ranking...
        </p>
        <CommunityCriticsSkeleton count={6} />
      </>
    );
  }
  if (error || !data) {
    return (
      <ErrorState
        title="No se pudo cargar el ranking"
        message={getErrorMessage(error)}
        onRetry={refetch}
        retrying={isFetching}
      />
    );
  }
  if (data.data.length === 0) {
    return (
      <EmptyState
        icon={<UsersIcon className="size-6" />}
        title="Todavía no hay críticos."
        description="Aparecen los usuarios que escribieron al menos una reseña."
      />
    );
  }
  return (
    <>
      <p className="text-sm text-muted">
        Ordenados por nivel y por cantidad de reseñas. El nivel sube con los títulos vistos.
      </p>
      <CommunityCritics critics={data.data} label="Ranking de críticos" />
    </>
  );
};
