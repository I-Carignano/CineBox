// "Tendencias en CineBox" y "Populares" (F9, DF45): dos secciones independientes con chips Todo / Películas / Series,
// que cambian el `type` de la query.
import type { TitleType } from "../lib/titles";
import { useGetHomePopularQuery, useGetHomeTrendingQuery } from "../store/api";
import type { HomeTrending } from "../types/home";
import { HomeSection, TitleRow } from "./HomeSection";
import { TypeFilter } from "./TypeFilter";
import { EmptyState } from "./ui/EmptyState";

interface RankingProps {
  type: TitleType | undefined;
  onTypeChange: (type: TitleType | undefined) => void;
  from: string;
}

const NOTHING = <EmptyState title="Todavía no hay títulos para mostrar acá" />;

// El backend completa con los mejor puntuados cuando en la semana se calificó poco: el texto no promete de más.
const trendingSubtitle = (meta: HomeTrending["meta"] | undefined): string | undefined => {
  if (!meta) return undefined;
  if (meta.fromRatings === 0)
    return "Esta semana todavía no hay calificaciones: te dejamos los mejor puntuados";
  const base = "Lo más calificado en CineBox esta semana";
  return meta.filled > 0 ? `${base}, completado con los mejor puntuados` : base;
};

export const CineboxTrending = ({ type, onTypeChange, from }: RankingProps) => {
  const { currentData, error, isFetching, refetch } = useGetHomeTrendingQuery({ type });
  const title = "Tendencias en CineBox";

  return (
    <HomeSection
      title={title}
      subtitle={trendingSubtitle(currentData?.meta)}
      controls={<TypeFilter value={type} onChange={onTypeChange} label={`Tipo en ${title}`} />}
    >
      <TitleRow
        key={type ?? "all"}
        label={title}
        titles={currentData?.data}
        error={error}
        retrying={isFetching}
        onRetry={refetch}
        from={from}
        empty={NOTHING}
      />
    </HomeSection>
  );
};

export const PopularTitles = ({ type, onTypeChange, from }: RankingProps) => {
  const { currentData, error, isFetching, refetch } = useGetHomePopularQuery({ type });
  const title = "Populares";

  return (
    <HomeSection
      title={title}
      subtitle="Los más populares según TMDB"
      controls={<TypeFilter value={type} onChange={onTypeChange} label={`Tipo en ${title}`} />}
    >
      <TitleRow
        key={type ?? "all"}
        label={title}
        titles={currentData?.data}
        error={error}
        retrying={isFetching}
        onRetry={refetch}
        from={from}
        empty={NOTHING}
      />
    </HomeSection>
  );
};
