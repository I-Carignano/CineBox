// Lista de sesiones abiertas con sus acciones (F6, DF37). La usan dos pantallas:
//   - Perfil, "Mis sesiones" (sin userId): GET /api/sesiones. "Cerrar" en cada una menos la actual (para esa está
//     "Cerrar sesión") y "Cerrar todas las demás" con confirmación.
//   - /admin/usuarios, panel "Sesiones" (con userId): GET /api/sesiones/usuario/:userId. "Cerrar" en cada una y
//     "Cerrar todas" con confirmación. A quién puede gestionar el admin lo decide el backend (DF17).
// Los datos salen de RTK Query: cerrar invalida "Sessions" y la lista se vuelve a pedir sola. Cada vez que se monta
// pide la lista de nuevo (refetchOnMountOrArgChange): las sesiones cambian fuera de la app (otro dispositivo).
import { skipToken } from "@reduxjs/toolkit/query";
import { useState, type ReactNode } from "react";
import { useToast } from "../hooks/useToast";
import { getErrorMessage } from "../lib/api";
import { formatDateTime, formatRelative } from "../lib/format";
import {
  useGetMySessionsQuery,
  useGetUserSessionsQuery,
  useRevokeAllUserSessionsMutation,
  useRevokeMyOtherSessionsMutation,
  useRevokeMySessionMutation,
  useRevokeUserSessionMutation,
} from "../store/api";
import type { DeviceType, Session } from "../types/session";
import { ConfirmDialog } from "./ConfirmDialog";
import { Button } from "./ui/Button";
import { EmptyState } from "./ui/EmptyState";
import { ErrorState } from "./ui/ErrorState";
import { HelpCircleIcon, MonitorIcon, SmartphoneIcon, TabletIcon } from "./ui/icons";
import { Skeleton } from "./ui/Skeleton";

interface SessionManagerProps {
  // Sin userId: las sesiones propias. Con userId: las de ese usuario (panel del admin).
  userId?: string;
  // Cómo nombrar al dueño en los textos del panel del admin (ej.: "@juan").
  ownerLabel?: string;
}

const DEVICE_LABELS: Record<DeviceType, string> = {
  desktop: "Computadora",
  mobile: "Celular",
  tablet: "Tablet",
};

const DEVICE_ICONS: Record<DeviceType, (props: { className?: string }) => ReactNode> = {
  desktop: MonitorIcon,
  mobile: SmartphoneIcon,
  tablet: TabletIcon,
};

// "Opera en Windows"; si falta una parte, la otra; si no se reconoce nada, "Dispositivo desconocido".
const describeSession = (session: Session): string => {
  if (session.browser && session.os) return `${session.browser} en ${session.os}`;
  return session.browser ?? session.os ?? "Dispositivo desconocido";
};

const sessionsText = (count: number): string => (count === 1 ? "1 sesión" : `${count} sesiones`);

// Momento relativo ("hace 2 horas") con la fecha y hora exactas al pasar el mouse.
const When = ({ iso }: { iso: string }) => (
  <time dateTime={iso} title={formatDateTime(iso)}>
    {formatRelative(iso)}
  </time>
);

export const SessionManager = ({ userId, ownerLabel = "este usuario" }: SessionManagerProps) => {
  const isMine = userId === undefined;
  const { showToast } = useToast();
  // Una sola de las dos queries se hace de verdad; la otra queda en skipToken.
  const mine = useGetMySessionsQuery(isMine ? undefined : skipToken, {
    refetchOnMountOrArgChange: true,
  });
  const ofUser = useGetUserSessionsQuery(userId ?? skipToken, { refetchOnMountOrArgChange: true });
  const { data: sessions, error, isLoading, isFetching, refetch } = isMine ? mine : ofUser;

  const [revokeMySession] = useRevokeMySessionMutation();
  const [revokeUserSession] = useRevokeUserSessionMutation();
  const [revokeMyOthers, { isLoading: revokingMyOthers }] = useRevokeMyOtherSessionsMutation();
  const [revokeAllOfUser, { isLoading: revokingAllOfUser }] = useRevokeAllUserSessionsMutation();
  const revokingAll = revokingMyOthers || revokingAllOfUser;

  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [confirmingAll, setConfirmingAll] = useState(false);

  // La actual no se cierra desde acá (solo aparece en las propias, o si el admin mira las suyas).
  const closable = sessions?.filter((session) => !session.current) ?? [];
  const hasCurrent = sessions?.some((session) => session.current) ?? false;

  const handleRevoke = async (session: Session) => {
    setRevokingId(session.id);
    try {
      if (userId === undefined) await revokeMySession(session.id).unwrap();
      else await revokeUserSession({ userId, sessionId: session.id }).unwrap();
      showToast(`Sesión cerrada: ${describeSession(session)}`);
    } catch (err) {
      // Ej.: 404 si ya se había cerrado en el otro dispositivo (la lista igual se vuelve a pedir).
      showToast(getErrorMessage(err), "error");
    } finally {
      setRevokingId(null);
    }
  };

  const handleRevokeAll = async () => {
    try {
      const { revoked } =
        userId === undefined
          ? await revokeMyOthers().unwrap()
          : await revokeAllOfUser(userId).unwrap();
      showToast(
        revoked === 0
          ? "No había sesiones para cerrar"
          : revoked === 1
            ? "Se cerró 1 sesión"
            : `Se cerraron ${revoked} sesiones`,
      );
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setConfirmingAll(false);
    }
  };

  if (isLoading) {
    return (
      <div role="status" className="flex flex-col gap-3">
        <span className="sr-only">Cargando sesiones...</span>
        <Skeleton className="h-20 w-full" />
        <Skeleton className="h-20 w-full" />
      </div>
    );
  }

  if (error) {
    return (
      <ErrorState
        title="No se pudieron cargar las sesiones"
        message={getErrorMessage(error)}
        onRetry={refetch}
        retrying={isFetching}
      />
    );
  }

  if (!sessions || sessions.length === 0) {
    return (
      <EmptyState
        icon={<MonitorIcon className="size-6" />}
        title="No hay sesiones abiertas"
        description={
          isMine ? undefined : `${ownerLabel} no tiene ninguna sesión abierta en este momento.`
        }
      />
    );
  }

  const revokeAllLabel = hasCurrent ? "Cerrar todas las demás" : "Cerrar todas";

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted" aria-live="polite">
          {sessionsText(sessions.length)} {sessions.length === 1 ? "abierta" : "abiertas"}
        </p>
        {closable.length > 0 && (
          <Button
            variant="danger"
            size="sm"
            onClick={() => setConfirmingAll(true)}
            disabled={revokingAll || revokingId !== null}
          >
            {revokeAllLabel}
          </Button>
        )}
      </div>

      <ul className="flex flex-col gap-2" aria-label="Sesiones abiertas">
        {sessions.map((session) => {
          const description = describeSession(session);
          const DeviceIcon = session.deviceType ? DEVICE_ICONS[session.deviceType] : HelpCircleIcon;
          return (
            <li
              key={session.id}
              className={`flex items-start gap-3 rounded-lg border p-3 ${session.current ? "border-gold/60 bg-gold-soft" : "border-border bg-surface-2"}`}
            >
              <span className="mt-0.5 shrink-0 text-muted">
                <DeviceIcon className="size-6" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-x-2 gap-y-1 font-medium">
                  <span className="break-words" title={session.userAgent ?? undefined}>
                    {description}
                  </span>
                  <span className="sr-only">
                    {session.deviceType ? `(${DEVICE_LABELS[session.deviceType]})` : ""}
                  </span>
                  {session.current && (
                    <span className="rounded bg-gold px-1.5 py-0.5 text-xs font-semibold text-on-gold">
                      Esta sesión
                    </span>
                  )}
                </p>
                <ul className="mt-1 flex flex-col text-xs text-muted sm:flex-row sm:flex-wrap sm:gap-x-3">
                  <li>
                    Inició <When iso={session.createdAt} />
                  </li>
                  <li>
                    Última actividad: <When iso={session.updatedAt} />
                  </li>
                  {session.ipAddress && <li>IP {session.ipAddress}</li>}
                </ul>
              </div>
              {!session.current && (
                <Button
                  variant="secondary"
                  size="sm"
                  className="shrink-0"
                  onClick={() => handleRevoke(session)}
                  loading={revokingId === session.id}
                  disabled={revokingAll || (revokingId !== null && revokingId !== session.id)}
                  aria-label={`Cerrar la sesión de ${description}`}
                >
                  {revokingId === session.id ? "Cerrando..." : "Cerrar"}
                </Button>
              )}
            </li>
          );
        })}
      </ul>

      {isMine && closable.length === 0 && (
        <p className="text-sm text-muted">No tenés sesiones abiertas en otros dispositivos.</p>
      )}

      {confirmingAll && (
        <ConfirmDialog
          title={isMine ? "Cerrar las demás sesiones" : "Cerrar sesiones"}
          message={
            isMine
              ? `Se va a cerrar ${closable.length === 1 ? "la sesión abierta" : `las ${closable.length} sesiones abiertas`} en otros dispositivos. Esta sesión sigue abierta.`
              : hasCurrent
                ? `Se van a cerrar ${sessionsText(closable.length)}. La sesión con la que estás ahora sigue abierta.`
                : `Se van a cerrar ${closable.length === 1 ? "la sesión" : `las ${closable.length} sesiones`} de ${ownerLabel}. Va a tener que volver a iniciar sesión en cada dispositivo.`
          }
          confirmLabel={`Sí, ${revokeAllLabel.charAt(0).toLowerCase()}${revokeAllLabel.slice(1)}`}
          busyLabel="Cerrando..."
          danger
          busy={revokingAll}
          onConfirm={handleRevokeAll}
          onCancel={() => setConfirmingAll(false)}
        />
      )}
    </div>
  );
};
