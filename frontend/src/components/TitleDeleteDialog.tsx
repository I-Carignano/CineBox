// Confirmaciones de baja de un título (DF27), sobre ConfirmDialog. Son dos modales distintos a propósito,
// para que nunca se confunda una baja que se puede deshacer con una que no:
//   "soft"      → baja lógica (botón ámbar): se oculta del catálogo y se puede restaurar desde Inactivas.
//   "permanent" → baja física (botón rojo): se borra de la base para siempre.
import { formatDateTime, formatYear } from "../lib/format";
import { TYPE_LABELS } from "../lib/titles";
import type { Title } from "../types/title";
import { ConfirmDialog } from "./ConfirmDialog";

export type TitleDeleteMode = "soft" | "permanent";

interface TitleDeleteDialogProps {
  mode: TitleDeleteMode;
  title: Title;
  busy: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const TitleDeleteDialog = ({ mode, title, busy, onConfirm, onCancel }: TitleDeleteDialogProps) => {
  const summary = [
    { label: "Título", value: title.title },
    { label: "Tipo", value: TYPE_LABELS[title.type] },
    { label: "Año", value: title.releaseDate ? formatYear(title.releaseDate) : "—" },
    { label: "Origen", value: title.source === "tmdb" ? `TMDB (#${title.tmdbId})` : "Alta manual" },
  ];

  if (mode === "soft") {
    return (
      <ConfirmDialog
        title="Dar de baja el título"
        message="El título se ocultará del catálogo público. Podés restaurarlo desde Inactivas."
        summary={summary}
        confirmLabel="Sí, dar de baja"
        busyLabel="Dando de baja..."
        warning
        busy={busy}
        onConfirm={onConfirm}
        onCancel={onCancel}
      />
    );
  }

  return (
    <ConfirmDialog
      title="Eliminar definitivamente"
      message="Se eliminará definitivamente. Esta acción no se puede deshacer."
      summary={
        title.deletedAt
          ? [...summary, { label: "Dado de baja", value: formatDateTime(title.deletedAt) }]
          : summary
      }
      confirmLabel="Sí, eliminar definitivamente"
      busyLabel="Eliminando..."
      danger
      busy={busy}
      onConfirm={onConfirm}
      onCancel={onCancel}
    />
  );
};
