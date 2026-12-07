// Page "/" (F9): el inicio, público. Carrusel grande de estrenos a todo el ancho, acceso a Modo deslizar, tendencias
// de la semana, recomendados, banner de ¿Qué veo hoy?, tendencias en CineBox, populares y, al final, "De la comunidad"
// (DF73). Cada sección pide lo suyo.
// Los tipos elegidos van en la URL (?tendencias=movie&populares=series), como los filtros del catálogo: al volver del
// detalle queda lo que estaba.
import { useLocation, useSearchParams } from "react-router";
import { HomeCommunity } from "../components/HomeCommunity";
import { HomeHero } from "../components/HomeHero";
import { HomeQuizBanner } from "../components/HomeQuizBanner";
import { CineboxTrending, PopularTitles } from "../components/HomeRankings";
import { HomeRecommended } from "../components/HomeRecommended";
import { HomeShortcuts } from "../components/HomeShortcuts";
import { HomeWeeklyTrending } from "../components/HomeWeeklyTrending";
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
    // El Layout no le pone contenedor a "/": el carrusel va de borde a borde y el resto lleva el suyo.
    <div className="flex min-w-0 flex-col">
      <h1 className="sr-only">Inicio de CineBox</h1>
      <HomeHero from={from} />
      {/* min-w-0: los carruseles scrollean adentro en vez de ensanchar la página. */}
      <div className="mx-auto flex w-full max-w-7xl min-w-0 flex-col gap-8 px-4 py-6 sm:px-6">
        <HomeShortcuts />
        <HomeWeeklyTrending from={from} />
        <HomeRecommended from={from} />
        <HomeQuizBanner />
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
        <HomeCommunity from={from} />
      </div>
    </div>
  );
};
