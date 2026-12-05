// "Tendencias de la semana" (F9, DF46 y DF48): GET /inicio/tmdb-tendencias con window=week, sin selector. Si el
// proveedor falló llegan las destacadas y la bajada lo dice; sin nada para mostrar, la sección no se dibuja.
import { useGetTmdbTrendingQuery } from "../store/api";
import { CardRow, HomeSection } from "./HomeSection";
import { HomeTitleCard } from "./TitleCard";

const TITLE = "Tendencias de la semana";

export const HomeWeeklyTrending = ({ from }: { from: string }) => {
  const { data, error, isFetching, refetch } = useGetTmdbTrendingQuery();
  if (data && data.data.length === 0) return null;

  return (
    <HomeSection
      title={TITLE}
      subtitle={
        data?.meta.source === "featured"
          ? "Ahora no pudimos traerlas: te dejamos las destacadas"
          : undefined
      }
    >
      <CardRow
        label={TITLE}
        cards={data?.data.map((card) => (
          <HomeTitleCard key={card.id} card={card} from={from} />
        ))}
        error={error}
        retrying={isFetching}
        onRetry={refetch}
        empty={null}
      />
    </HomeSection>
  );
};
