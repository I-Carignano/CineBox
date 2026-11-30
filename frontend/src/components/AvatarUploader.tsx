// Foto de perfil editable (F7, DF38), en el encabezado de /perfil: el avatar grande con un botón de cámara para
// subir o cambiar la foto y, si tiene una, "Quitar foto" (con confirmación).
// Al elegir un archivo: valida tipo y tamaño en el cliente, lo recorta a 512 × 512 con canvas (lib/avatar-image.ts,
// eso descarta EXIF/GPS), muestra la vista previa con un spinner, lo sube como multipart (campo "avatar") y refresca
// la sesión: el avatar nuevo aparece en el header y en el perfil sin recargar. Las reseñas y las listas se
// actualizan porque la mutation invalida sus tags.
import { useEffect, useRef, useState, type ChangeEvent, type ReactNode } from "react";
import { useToast } from "../hooks/useToast";
import { getErrorMessage, getErrorStatus } from "../lib/api";
import { cropAvatar, validateAvatarFile } from "../lib/avatar-image";
import { useSession } from "../lib/auth-client";
import { useDeleteAvatarMutation, useUploadAvatarMutation } from "../store/api";
import { ConfirmDialog } from "./ConfirmDialog";
import { Avatar } from "./ui/Avatar";
import { CameraIcon } from "./ui/icons";

interface AvatarUploaderProps {
  name: string;
  email: string;
  image: string | null | undefined;
  // Lo que va al lado del avatar (el título del perfil); "Quitar foto" queda debajo.
  children?: ReactNode;
}

// Mensaje claro para cada error del back. El 400 ya viene en castellano y dice qué pasó.
const errorMessage = (err: unknown, fallback: string): string => {
  const status = getErrorStatus(err);
  if (status === 413) return "La imagen es demasiado grande: el máximo es 2 MB";
  if (status === 503)
    return "La subida de fotos no está disponible en este momento. Probá más tarde.";
  if (status === 401) return "Tu sesión venció: volvé a iniciar sesión";
  if (status === 400 || status === undefined) return getErrorMessage(err); // 400 del back o sin conexión
  return fallback;
};

export const AvatarUploader = ({ name, email, image, children }: AvatarUploaderProps) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const { refetch } = useSession();
  const { showToast } = useToast();
  const [uploadAvatar] = useUploadAvatarMutation();
  const [deleteAvatar, { isLoading: removing }] = useDeleteAvatarMutation();
  // Vista previa local (URL blob: de la imagen recortada) mientras sube.
  const [preview, setPreview] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [confirmingRemove, setConfirmingRemove] = useState(false);
  const busy = uploading || removing;

  // Libera la URL blob: anterior cuando cambia o al desmontar.
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );

  const handleFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    // Se vacía para que elegir el mismo archivo otra vez vuelva a disparar onChange.
    event.target.value = "";
    if (!file) return;

    const invalid = validateAvatarFile(file);
    if (invalid) {
      showToast(invalid, "error");
      return;
    }

    setUploading(true);
    try {
      let cropped: Awaited<ReturnType<typeof cropAvatar>>;
      try {
        cropped = await cropAvatar(file);
      } catch {
        showToast("No se pudo leer la imagen. Probá con otra.", "error");
        return;
      }
      setPreview(URL.createObjectURL(cropped.blob));
      const data = new FormData();
      data.append("avatar", cropped.blob, cropped.filename);
      await uploadAvatar(data).unwrap();
      await refetch();
      showToast(image ? "Foto de perfil actualizada" : "Foto de perfil guardada");
    } catch (err) {
      showToast(errorMessage(err, "No se pudo guardar la foto. Probá de nuevo."), "error");
    } finally {
      setUploading(false);
      setPreview(null);
    }
  };

  const handleRemove = async () => {
    try {
      await deleteAvatar().unwrap();
      await refetch();
      showToast("Foto de perfil quitada");
    } catch (err) {
      showToast(errorMessage(err, "No se pudo quitar la foto. Probá de nuevo."), "error");
    } finally {
      setConfirmingRemove(false);
    }
  };

  return (
    <div className="flex items-center gap-4">
      <div className="relative shrink-0" aria-busy={uploading || undefined}>
        <Avatar name={name} email={email} image={preview ?? image} size="xl" />
        {uploading && (
          <span
            role="status"
            className="absolute inset-0 flex items-center justify-center rounded-full bg-black/60"
          >
            <span
              aria-hidden="true"
              className="size-8 animate-spin rounded-full border-3 border-gold border-r-transparent"
            />
            <span className="sr-only">Subiendo foto...</span>
          </span>
        )}
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={busy}
          aria-label={image ? "Cambiar foto de perfil" : "Subir foto de perfil"}
          title={image ? "Cambiar foto" : "Subir foto"}
          className="absolute -right-1 -bottom-1 flex size-9 items-center justify-center rounded-full border-2 border-surface bg-gold text-on-gold transition hover:bg-gold-hover disabled:cursor-not-allowed disabled:opacity-60"
        >
          <CameraIcon className="size-5" />
        </button>
        {/* El selector de archivos nativo: lo abre el botón de la cámara (fuera del orden de tabulación). */}
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={handleFile}
          tabIndex={-1}
          aria-hidden="true"
          className="sr-only"
        />
      </div>

      <div className="min-w-0">
        {children}
        {image && (
          <button
            type="button"
            onClick={() => setConfirmingRemove(true)}
            disabled={busy}
            className="mt-1 rounded text-sm text-muted underline hover:text-text disabled:opacity-50"
          >
            Quitar foto
          </button>
        )}
      </div>

      {confirmingRemove && (
        <ConfirmDialog
          title="Quitar foto de perfil"
          message="¿Quitar tu foto de perfil? Se va a volver a ver tu inicial. Podés subir otra cuando quieras."
          confirmLabel="Sí, quitar foto"
          busyLabel="Quitando..."
          danger
          busy={removing}
          onConfirm={handleRemove}
          onCancel={() => setConfirmingRemove(false)}
        />
      )}
    </div>
  );
};
