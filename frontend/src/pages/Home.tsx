// Page "/" (F9): el inicio, público. Carrusel grande de tendencias, accesos a lo que viene, recomendados,
// tendencias en CineBox y populares. Cada sección pide lo suyo.
// El período y los tipos elegidos van en la URL (?periodo=semana&tendencias=movie&populares=series), como los filtros
// del catálogo: al volver del detalle queda lo que estaba.
import { useLocation, useSearchParams } from "react-router";
import { HomeHero } from "../components/HomeHero";
import { CineboxTrending, PopularTitles } from "../components/HomeRankings";
import { HomeRecommended } from "../components/HomeRecommended";
import { HomeShortcuts } from "../components/HomeShortcuts";
import { TITLE_TYPES, type TitleType } from "../lib/titles";

const toType = (value: string | null): TitleType | undefined =>
  TITLE_TYPES.find((type) => type === value);

export const Home = () => {
  const location = useLocation();
  const from = `${location.pathname}${location.search}`;
  const [searchParams, setSearchParams] = useSearchParams();

  // Sin valor se saca de la URL. replace: cambiar de chip no suma entradas al historial.
  const setParam = (name: string, value: string | undefined) =>
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (value) next.set(name, value);
        else next.delete(name);
        return next;
      },
      { replace: true },
    );

  return (
    // min-w-0: los carruseles scrollean adentro en vez de ensanchar la página.
    <div className="flex min-w-0 flex-col gap-8">
      <h1 className="sr-only">Inicio de CineBox</h1>
      <HomeHero
        period={searchParams.get("periodo") === "semana" ? "week" : "day"}
        onPeriodChange={(period) => setParam("periodo", period === "week" ? "semana" : undefined)}
        from={from}
      />
      <HomeShortcuts />
      <HomeRecommended from={from} />
      <CineboxTrending
        type={toType(searchParams.get("tendencias"))}
        onTypeChange={(type) => setParam("tendencias", type)}
        from={from}
      />
      <PopularTitles
        type={toType(searchParams.get("populares"))}
        onTypeChange={(type) => setParam("populares", type)}
        from={from}
      />
    </div>
  );
};
