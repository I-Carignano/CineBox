// Page "/comunidad/usuarios/:id" (DF73), pública: el perfil de otra persona. Foto, nombre, @usuario, insignia de nivel,
// "Miembro desde" y contadores; abajo, sus últimas reseñas y sus listas públicas. Nunca email, rol ni listas privadas
// (el backend no los manda). Un usuario que no existe, se eliminó o está dado de baja es 404 (la pantalla de no
// encontrado de la app). Si es el propio usuario, un botón lleva a su perfil de verdad.
import { Link, useLocation, useParams } from "react-router";
import { CommunityReviewCard } from "../components/CommunityReviewCard";
import { LIST_GRID_CLASS, ListCard, ListCardSkeleton } from "../components/ListCard";
import { LevelPill } from "../components/LevelPill";
import { Avatar } from "../components/ui/Avatar";
import { buttonClasses } from "../components/ui/button-classes";
import { Card } from "../components/ui/Card";
import { EmptyState } from "../components/ui/EmptyState";
import { ErrorState } from "../components/ui/ErrorState";
import { ChevronLeftIcon, ListIcon, StarIcon } from "../components/ui/icons";
import { SectionTitle } from "../components/ui/SectionTitle";
import { Skeleton } from "../components/ui/Skeleton";
import { getErrorMessage, getErrorStatus } from "../lib/api";
import { useSession } from "../lib/auth-client";
import { toListSummary } from "../lib/community";
import { formatMonthYear } from "../lib/format";
import { authorName, plural } from "../lib/ratings";
import { useGetCommunityProfileQuery } from "../store/api";
import type { CommunityCounts } from "../types/community";
import { NotFound } from "./NotFound";

const Stat = ({ value, label }: { value: number; label: string }) => (
  <div className="flex flex-col items-center rounded-xl border border-border bg-bg px-3 py-2 text-center">
    <dd className="font-display text-xl font-semibold text-gold">
      {value.toLocaleString("es-AR")}
    </dd>
    <dt className="text-xs text-muted">{label}</dt>
  </div>
);

const Counters = ({ counts }: { counts: CommunityCounts }) => (
  <dl className="grid w-full grid-cols-3 gap-2 sm:max-w-md">
    <Stat value={counts.watched} label={counts.watched === 1 ? "Título visto" : "Títulos vistos"} />
    <Stat value={counts.reviews} label={counts.reviews === 1 ? "Reseña" : "Reseñas"} />
    <Stat value={counts.lists} label={counts.lists === 1 ? "Lista pública" : "Listas públicas"} />
  </dl>
);

const ProfileSkeleton = () => (
  <div className="flex flex-col gap-6">
    <p role="status" className="sr-only">
      Cargando el perfil...
    </p>
    <Card className="flex flex-col gap-4 sm:flex-row sm:items-center">
      <Skeleton className="size-24 shrink-0 rounded-full" />
      <div className="flex flex-1 flex-col gap-3">
        <Skeleton className="h-7 w-48" />
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-14 w-full max-w-md" />
      </div>
    </Card>
    <div className={LIST_GRID_CLASS}>
      <ListCardSkeleton />
      <ListCardSkeleton />
    </div>
  </div>
);

export const CommunityProfile = () => {
  const { id = "" } = useParams();
  const location = useLocation();
  const from = `${location.pathname}${location.search}`;
  const { data: session } = useSession();
  const { data, isLoading, isFetching, error, refetch } = useGetCommunityProfileQuery(id);

  if (isLoading) return <ProfileSkeleton />;
  if (error || !data) {
    const status = getErrorStatus(error);
    if (status === 404 || status === 400) return <NotFound />;
    return (
      <ErrorState
        title="No se pudo cargar el perfil"
        message={getErrorMessage(error)}
        onRetry={refetch}
        retrying={isFetching}
      />
    );
  }

  const profile = data.data;
  const isMe = session?.user.id === profile.id;
  const owner = {
    id: profile.id,
    name: profile.name,
    username: profile.username,
    image: profile.image,
  };

  return (
    <article className="flex flex-col gap-6">
      <Link
        to="/comunidad"
        className="inline-flex items-center gap-1 self-start rounded text-sm text-muted hover:text-gold"
      >
        <ChevronLeftIcon className="size-4" />
        Comunidad
      </Link>

      <Card className="flex flex-col items-center gap-4 text-center sm:flex-row sm:items-center sm:text-left">
        <Avatar name={profile.name ?? profile.username} image={profile.image} size="xl" />
        <div className="flex min-w-0 flex-1 flex-col items-center gap-3 sm:items-start">
          <div className="flex min-w-0 flex-col items-center gap-1 sm:items-start">
            <h1 className="max-w-full text-2xl font-semibold break-words">{authorName(profile)}</h1>
            {profile.name && profile.username && (
              <p className="max-w-full truncate text-sm text-muted">@{profile.username}</p>
            )}
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
            <LevelPill levelKey={profile.level.key} name={profile.level.name} />
            {profile.memberSince && (
              <span className="text-sm text-muted">
                Miembro desde {formatMonthYear(profile.memberSince)}
              </span>
            )}
          </div>
          <Counters counts={profile.counts} />
        </div>
        {isMe && (
          <Link to="/perfil" className={buttonClasses("primary", "md", "shrink-0")}>
            Ir a mi perfil
          </Link>
        )}
      </Card>

      <section aria-labelledby="profile-reviews" className="flex flex-col gap-3">
        <SectionTitle id="profile-reviews" title="Últimas reseñas" />
        {profile.reviews.length === 0 ? (
          <EmptyState
            icon={<StarIcon className="size-6" />}
            title={`${isMe ? "Todavía no escribiste" : "Todavía no escribió"} reseñas.`}
          />
        ) : (
          <>
            <p className="text-sm text-muted">
              {profile.counts.reviews > profile.reviews.length
                ? `Las ${profile.reviews.length} más recientes de ${plural(profile.counts.reviews, "reseña", "reseñas")}`
                : plural(profile.counts.reviews, "reseña", "reseñas")}
            </p>
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {profile.reviews.map((review) => (
                <CommunityReviewCard key={review.id} review={review} from={from} />
              ))}
            </div>
          </>
        )}
      </section>

      <section aria-labelledby="profile-lists" className="flex flex-col gap-3">
        <SectionTitle id="profile-lists" title="Listas públicas" />
        {profile.lists.length === 0 ? (
          <EmptyState
            icon={<ListIcon className="size-6" />}
            title={`${isMe ? "Todavía no tenés" : "Todavía no tiene"} listas públicas.`}
          />
        ) : (
          <div className={LIST_GRID_CLASS}>
            {profile.lists.map((list) => (
              <ListCard key={list.id} list={toListSummary(list, owner)} />
            ))}
          </div>
        )}
      </section>
    </article>
  );
};
