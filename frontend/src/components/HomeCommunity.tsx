// "De la comunidad" (DF73), al final del inicio: ranking de críticos (los 5 primeros), listas destacadas y reseñas
// recientes (el mismo orden que las pestañas de /comunidad), con UN
// solo pedido (GET /inicio/comunidad). No frena al resto del inicio: tiene su propio skeleton y, si el pedido falla o
// no hay nada para mostrar, la sección directamente no se dibuja (es un extra, no tiene que estorbar con un error).
// Cada bloque tiene su "Ver todo" a la pestaña de /comunidad que le toca.
import type { ReactNode } from "react";
import { Link } from "react-router";
import { communityTabPath, toListSummary, type CommunityTab } from "../lib/community";
import { useGetHomeCommunityQuery } from "../store/api";
import { CommunityCritics, CommunityCriticsSkeleton } from "./CommunityCritics";
import { CommunityReviewCard, CommunityReviewSkeleton } from "./CommunityReviewCard";
import { HomeSection } from "./HomeSection";
import { ListCard, ListCardSkeleton } from "./ListCard";
import { Carousel } from "./ui/Carousel";

const Block = ({
  title,
  tab,
  children,
}: {
  title: string;
  tab: CommunityTab;
  children: ReactNode;
}) => (
  <div className="flex min-w-0 flex-col gap-3">
    <div className="flex items-center justify-between gap-3">
      <h3 className="text-lg font-semibold">{title}</h3>
      <Link
        to={communityTabPath(tab)}
        className="rounded text-sm font-medium text-gold hover:underline"
      >
        Ver todo<span className="sr-only"> de {title.toLowerCase()}</span>{" "}
        <span aria-hidden="true">→</span>
      </Link>
    </div>
    {children}
  </div>
);

const SectionSkeleton = () => (
  <div className="flex flex-col gap-6">
    <p role="status" className="sr-only">
      Cargando lo que pasa en la comunidad...
    </p>
    <CommunityCriticsSkeleton count={3} />
    <div className="flex gap-3 overflow-hidden">
      <div className="w-56 shrink-0">
        <ListCardSkeleton />
      </div>
      <div className="w-56 shrink-0">
        <ListCardSkeleton />
      </div>
    </div>
    <div className="flex gap-3 overflow-hidden">
      <div className="w-72 shrink-0 sm:w-80">
        <CommunityReviewSkeleton />
      </div>
      <div className="w-72 shrink-0 sm:w-80">
        <CommunityReviewSkeleton />
      </div>
    </div>
  </div>
);

const TITLE = "De la comunidad";

export const HomeCommunity = ({ from }: { from: string }) => {
  const { data, error } = useGetHomeCommunityQuery();
  // Si falla, o no hay nada, no se muestra (ni error ni vacío).
  if (error) return null;
  const home = data?.data;
  if (home && home.reviews.length + home.lists.length + home.critics.length === 0) return null;

  return (
    <HomeSection title={TITLE} subtitle="Lo que opina y arma la gente de CineBox">
      {!home ? (
        <SectionSkeleton />
      ) : (
        <div className="flex min-w-0 flex-col gap-6">
          {home.critics.length > 0 && (
            <Block title="Ranking de críticos" tab="criticos">
              <CommunityCritics critics={home.critics} label="Los 5 críticos con más nivel" />
            </Block>
          )}
          {home.lists.length > 0 && (
            <Block title="Listas destacadas" tab="listas">
              <Carousel
                label="Listas destacadas de la comunidad"
                itemClassName="w-56 sm:w-60"
                remember
              >
                {home.lists.map((list) => (
                  <ListCard key={list.id} list={toListSummary(list, list.owner)} />
                ))}
              </Carousel>
            </Block>
          )}
          {home.reviews.length > 0 && (
            <Block title="Reseñas recientes" tab="resenas">
              <Carousel
                label="Reseñas recientes de la comunidad"
                itemClassName="w-72 sm:w-80"
                remember
              >
                {home.reviews.map((review) => (
                  <CommunityReviewCard key={review.id} review={review} from={from} compact />
                ))}
              </Carousel>
            </Block>
          )}
        </div>
      )}
    </HomeSection>
  );
};
