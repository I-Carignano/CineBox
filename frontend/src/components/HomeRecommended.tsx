// "Recomendados para vos" (F9, DF45, DF70, DF71): con sesión, títulos parecidos a lo que el usuario calificó alto,
// marcó con Me gusta, quiere ver o juntó en listas. Sin nada de eso, invita a calificar; sin sesión, a registrarse.
import { Link } from "react-router";
import { useSession } from "../lib/auth-client";
import { useGetHomeRecommendedQuery } from "../store/api";
import { HomeSection, TitleRow, TitleRowSkeleton } from "./HomeSection";
import { buttonClasses } from "./ui/button-classes";
import { Card } from "./ui/Card";
import { EmptyState } from "./ui/EmptyState";
import { StarIcon } from "./ui/icons";

const TITLE = "Recomendados para vos";

const SignUpInvite = () => (
  <Card className="flex flex-col items-center gap-3 text-center">
    <p className="font-medium">Registrate y te recomendamos según tus gustos</p>
    <p className="max-w-md text-sm text-muted">
      Calificá lo que viste, armá tus listas y descubrí qué ver después.
    </p>
    <div className="flex flex-wrap justify-center gap-2">
      <Link to="/register" className={buttonClasses("primary")}>
        Crear cuenta
      </Link>
      {/* `from`: después de ingresar vuelve al inicio. */}
      <Link
        to="/login"
        state={{ from: { pathname: "/" }, back: true }}
        className={buttonClasses("secondary")}
      >
        Ya tengo cuenta
      </Link>
    </div>
  </Card>
);

// Aparte, para que la query solo exista con sesión (sin ella, el backend responde 401).
const Recommendations = ({ from }: { from: string }) => {
  // Depende de quién está logueado y de lo último que calificó.
  const { data, error, isFetching, refetch } = useGetHomeRecommendedQuery(undefined, {
    refetchOnMountOrArgChange: true,
  });
  const liked = data?.basedOn.titles ?? [];
  const nothingRated = data !== undefined && liked.length === 0;

  return (
    <HomeSection
      title={TITLE}
      subtitle={liked.length > 0 ? "Según lo que calificaste, te gustó y querés ver" : undefined}
    >
      {nothingRated ? (
        <EmptyState
          icon={<StarIcon className="size-6" />}
          title="Todavía no tenemos con qué recomendarte"
          description="Calificá con 4 estrellas o más, marcá Me gusta o sumá títulos a Quiero ver, y acá van a aparecer títulos parecidos."
          action={
            <Link to="/titulos" className={buttonClasses("primary", "sm")}>
              Calificar títulos
            </Link>
          }
        />
      ) : (
        <TitleRow
          label={TITLE}
          titles={data?.data}
          error={error}
          retrying={isFetching}
          onRetry={refetch}
          from={from}
          empty={<EmptyState title="No encontramos nada nuevo para vos por ahora" />}
        />
      )}
    </HomeSection>
  );
};

export const HomeRecommended = ({ from }: { from: string }) => {
  const { data: session, isPending } = useSession();

  if (session) return <Recommendations from={from} />;
  return (
    <HomeSection title={TITLE}>
      {isPending ? <TitleRowSkeleton label={TITLE} /> : <SignUpInvite />}
    </HomeSection>
  );
};
