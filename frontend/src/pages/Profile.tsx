// Ruta privada "/perfil": cualquier usuario logueado (ProtectedRoute garantiza que hay sesión). Perfil estilo
// Glynbox (F7, DF32 y DF41), pensado primero para el celular (375 px) y centrado en pantallas grandes.
//   - Encabezado: foto (F7, DF38, AvatarUploader), nombre, @usuario, rol si es admin y "Miembro desde"; arriba a la
//     derecha el botón del menú.
//   - Nivel con barra de progreso y contadores (ProfileSummaryBlock), de GET /perfil/resumen.
//   - Pestañas (MyActivity): Perfil (actividad reciente) · Ya vi · Para ver · Me gusta · Listas · Reseñas.
//   - Menú (hoja desde abajo): Editar perfil (datos y cuentas vinculadas), Mis sesiones, Mis listas y Cerrar sesión.
// Sin redes sociales ni favoritas fijadas. También muestra el aviso "sin permisos" (si lo mandaron desde /admin) y los
// errores de vinculación (Better Auth vuelve acá con ?error=<código>; con ?editar=1 vuelve con "Editar perfil" abierto).
import { useEffect, useState } from "react";
import { useLocation, useSearchParams } from "react-router";
import { AvatarUploader } from "../components/AvatarUploader";
import { EditProfileModal } from "../components/EditProfileModal";
import { MyActivity } from "../components/MyActivity";
import { ProfileMenu } from "../components/ProfileMenu";
import { ProfileSummaryBlock } from "../components/ProfileSummaryBlock";
import { SessionsModal } from "../components/SessionsModal";
import { MenuIcon } from "../components/ui/icons";
import { useToast } from "../hooks/useToast";
import { signOut, useSession } from "../lib/auth-client";
import { formatMonthYear } from "../lib/format";
import { getFirstAndLastName } from "../lib/names";
import { isAdminRole, roleLabel } from "../lib/roles";
import { useGetProfileSummaryQuery } from "../store/api";

// Códigos que Better Auth manda en /perfil?error=<código> cuando falla la vinculación de una cuenta.
const LINK_ERRORS: Record<string, string> = {
  account_already_linked_to_different_user: "Esa cuenta ya está vinculada a otro usuario.",
};

type Panel = "menu" | "edit" | "sessions" | null;

export const Profile = () => {
  const { data: session } = useSession();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const { showToast } = useToast();
  const forbidden = (location.state as { forbidden?: boolean } | null)?.forbidden;
  const linkError = searchParams.get("error");
  // Qué panel está abierto (null = ninguno). Al volver de vincular una cuenta (?editar=1) arranca en "Editar perfil".
  const [panel, setPanel] = useState<Panel>(() =>
    searchParams.get("editar") === "1" ? "edit" : null,
  );

  // El ?editar=1 se usa una sola vez: se saca de la URL para que un F5 no reabra el panel.
  useEffect(() => {
    if (!searchParams.has("editar")) return;
    setSearchParams(
      (previous) => {
        const next = new URLSearchParams(previous);
        next.delete("editar");
        return next;
      },
      { replace: true },
    );
  }, [searchParams, setSearchParams]);

  // Los contadores los usan el encabezado y las pestañas: una sola consulta.
  // refetchOnMountOrArgChange: son datos de quien está logueado (si cambia la cuenta, no se muestra la caché).
  const summary = useGetProfileSummaryQuery(undefined, { refetchOnMountOrArgChange: true });

  if (!session) return null;
  const { user } = session;
  const { firstName, lastName } = getFirstAndLastName(user);
  const displayName = `${firstName} ${lastName}`.trim() || user.name;
  // Mientras llega el resumen se usa la fecha de la sesión, así el encabezado no salta.
  const memberSince = summary.data?.memberSince ?? new Date(user.createdAt).toISOString();

  // Igual que el menú del header: cierra la sesión en la base y recarga en el inicio (consigna 4.4).
  const handleLogout = async () => {
    const { error } = await signOut();
    if (error) {
      showToast(error.message ?? "No se pudo cerrar la sesión", "error");
      return;
    }
    window.location.replace("/");
  };

  // "Mis listas" del menú: abre la pestaña Listas y baja hasta las pestañas.
  const goToLists = () => {
    setPanel(null);
    setSearchParams((previous) => {
      const next = new URLSearchParams(previous);
      next.set("actividad", "listas");
      next.delete("pagina");
      return next;
    });
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    requestAnimationFrame(() =>
      document
        .getElementById("mi-actividad")
        ?.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" }),
    );
  };

  return (
    <section className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      {forbidden && (
        <p
          role="alert"
          className="rounded border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-300"
        >
          No tenés permisos para entrar a esa sección.
        </p>
      )}
      {linkError && (
        <p
          role="alert"
          className="rounded border border-danger/40 bg-danger/10 p-3 text-sm text-red-300"
        >
          {LINK_ERRORS[linkError] ?? "No se pudo vincular la cuenta. Probá de nuevo."}
        </p>
      )}

      <header className="relative flex flex-col items-center gap-5 pt-2">
        <button
          type="button"
          onClick={() => setPanel("menu")}
          aria-label="Abrir el menú del perfil"
          aria-haspopup="dialog"
          className="absolute top-0 right-0 flex size-11 items-center justify-center rounded-full border border-border bg-surface text-text transition hover:border-gold hover:text-gold"
        >
          <MenuIcon className="size-5" />
        </button>

        <AvatarUploader stacked name={user.name} email={user.email} image={user.image}>
          <h1 className="text-2xl font-semibold">{displayName}</h1>
          {user.username && <p className="text-muted">@{user.username}</p>}
          {isAdminRole(user.role) && (
            <span className="mt-1 inline-block rounded bg-gold-soft px-2 py-0.5 text-xs font-medium text-gold">
              {roleLabel(user.role)}
            </span>
          )}
          <p className="text-sm text-muted">Miembro desde {formatMonthYear(memberSince)}</p>
        </AvatarUploader>

        <ProfileSummaryBlock
          data={summary.data}
          isLoading={summary.isLoading}
          isFetching={summary.isFetching}
          error={summary.error}
          onRetry={summary.refetch}
        />
      </header>

      <MyActivity userId={user.id} counts={summary.data?.counts} />

      {panel === "menu" && (
        <ProfileMenu
          onClose={() => setPanel(null)}
          onEdit={() => setPanel("edit")}
          onSessions={() => setPanel("sessions")}
          onLists={goToLists}
          onLogout={handleLogout}
        />
      )}
      {panel === "edit" && (
        <EditProfileModal
          user={user}
          firstName={firstName}
          lastName={lastName}
          onClose={() => setPanel(null)}
        />
      )}
      {panel === "sessions" && <SessionsModal onClose={() => setPanel(null)} />}
    </section>
  );
};
