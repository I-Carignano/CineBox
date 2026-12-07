// Póster o fondo de un título cargado a mano (F7, DF39), dentro del formulario del admin. Con `kind`:
//   "poster"   = 2:3 (el backend lo recorta a 500 × 750),  "backdrop" = 16:9 (1280 × 720).
// Muestra la imagen actual (o un placeholder), "Subir" / "Cambiar" y "Quitar" (con confirmación roja, como el
// avatar). Al elegir un archivo valida tipo y 5 MB en el navegador (lib/image-upload.ts) y lo sube tal cual
// como multipart (campo "imagen"): NO se recorta acá, el backend lo hace con sharp. Mientras sube muestra la
// vista previa local con un spinner. Al terminar, la mutation invalida los títulos y la imagen se actualiza sola.
import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { useToast } from "../hooks/useToast";
import { TITLE_IMAGE_MAX_BYTES, uploadErrorMessage, validateImageFile } from "../lib/image-upload";
import { useDeleteTitleImageMutation, useUploadTitleImageMutation } from "../store/api";
import type { TitleImageKind } from "../types/title";
import { ConfirmDialog } from "./ConfirmDialog";
import { Button } from "./ui/Button";
import { Poster } from "./ui/Poster";

// Todo lo que cambia entre el póster y el fondo.
const KINDS = {
  poster: {
    label: "Póster",
    noun: "póster",
    upload: "Subir póster",
    change: "Cambiar póster",
    hint: "Se recorta a 2:3 (500 × 750 px). JPG, PNG o WEBP, hasta 5 MB.",
  },
  backdrop: {
    label: "Fondo",
    noun: "fondo",
    upload: "Subir fondo",
    change: "Cambiar fondo",
    hint: "Se recorta a 16:9 (1280 × 720 px). JPG, PNG o WEBP, hasta 5 MB.",
  },
} as const;

interface TitleImageUploaderProps {
  titleId: string;
  titleName: string;
  kind: TitleImageKind;
  imageUrl: string | undefined;
}

export const TitleImageUploader = ({
  titleId,
  titleName,
  kind,
  imageUrl,
}: TitleImageUploaderProps) => {
  const config = KINDS[kind];
  const inputRef = useRef<HTMLInputElement>(null);
  const { showToast } = useToast();
  const [uploadImage] = useUploadTitleImageMutation();
  const [deleteImage, { isLoading: removing }] = useDeleteTitleImageMutation();
  // Vista previa local (URL blob: del archivo elegido) mientras sube.
  const [preview, setPreview] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [confirmingRemove, setConfirmingRemove] = useState(false);
  const busy = uploading || removing;
  const shown = preview ?? imageUrl;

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

    const invalid = validateImageFile(file, TITLE_IMAGE_MAX_BYTES);
    if (invalid) {
      showToast(invalid, "error");
      return;
    }

    setUploading(true);
    setPreview(URL.createObjectURL(file));
    try {
      const data = new FormData();
      data.append("imagen", file, file.name);
      await uploadImage({ id: titleId, kind, data }).unwrap();
      showToast(imageUrl ? `${config.label} actualizado` : `${config.label} guardado`);
    } catch (err) {
      showToast(
        uploadErrorMessage(err, {
          maxMb: 5,
          fallback: `No se pudo guardar el ${config.noun}. Probá de nuevo.`,
        }),
        "error",
      );
    } finally {
      setUploading(false);
      setPreview(null);
    }
  };

  const handleRemove = async () => {
    try {
      await deleteImage({ id: titleId, kind }).unwrap();
      showToast(`${config.label} quitado`);
    } catch (err) {
      showToast(
        uploadErrorMessage(err, {
          maxMb: 5,
          fallback: `No se pudo quitar el ${config.noun}. Probá de nuevo.`,
        }),
        "error",
      );
    } finally {
      setConfirmingRemove(false);
    }
  };

  const spinner = uploading && (
    <span
      role="status"
      className="absolute inset-0 flex items-center justify-center rounded-[10px] bg-black/60"
    >
      <span
        aria-hidden="true"
        className="size-8 animate-spin rounded-full border-3 border-gold border-r-transparent"
      />
      <span className="sr-only">Subiendo {config.noun}...</span>
    </span>
  );

  return (
    <div
      className={`flex gap-3 ${kind === "poster" ? "items-start" : "flex-col sm:flex-row sm:items-start"}`}
    >
      <div
        className={`relative shrink-0 ${kind === "poster" ? "w-24 sm:w-28" : "w-full sm:w-56"}`}
        aria-busy={uploading || undefined}
      >
        {kind === "poster" ? (
          // key: si la imagen anterior no cargó, el Poster recuerda el error; con otra URL arranca de cero.
          <Poster
            key={shown ?? "none"}
            title={titleName}
            src={shown}
            placeholder="Sin póster"
            className="w-full"
          />
        ) : shown ? (
          <img
            key={shown}
            src={shown}
            alt={`Fondo de ${titleName}`}
            className="aspect-video w-full rounded-[10px] bg-surface-2 object-cover"
          />
        ) : (
          <div
            role="img"
            aria-label={`Sin fondo de ${titleName}`}
            className="flex aspect-video w-full flex-col items-center justify-center gap-1 rounded-[10px] bg-surface-2 text-center"
          >
            <span className="text-3xl" aria-hidden="true">
              🎬
            </span>
            <span className="text-xs text-muted">Sin fondo</span>
          </div>
        )}
        {spinner}
      </div>

      <div className="flex min-w-0 flex-col items-start gap-2">
        <p className="text-sm font-medium text-text">{config.label}</p>
        <p className="text-xs text-muted">{config.hint}</p>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => inputRef.current?.click()}
            disabled={busy}
          >
            {imageUrl ? config.change : config.upload}
          </Button>
          {imageUrl && (
            <Button
              variant="danger"
              size="sm"
              onClick={() => setConfirmingRemove(true)}
              disabled={busy}
            >
              Quitar
            </Button>
          )}
        </div>
        {/* El selector de archivos nativo: lo abre el botón (fuera del orden de tabulación). */}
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

      {confirmingRemove && (
        <ConfirmDialog
          title={`Quitar ${config.noun}`}
          message={`¿Quitar el ${config.noun} de "${titleName}"? Se va a ver el placeholder. Podés subir otro cuando quieras.`}
          confirmLabel={`Sí, quitar ${config.noun}`}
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
