// Foto de perfil (F7, DF38): validación en el cliente y recorte en el navegador antes de subirla.
// El recorte vuelve a dibujar la imagen en un canvas y exporta una nueva: el archivo que llega a R2 ya no tiene
// los metadatos EXIF del original (como la ubicación GPS de las fotos de celular). El backend igual vuelve a
// validar tipo y tamaño (esto es para avisar rápido, no por seguridad).
export const AVATAR_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const AVATAR_MAX_BYTES = 2 * 1024 * 1024; // 2 MB, el mismo límite del backend
export const AVATAR_SIZE = 512; // lado del cuadrado que se sube, en px

// null = sirve; si no, el mensaje para mostrar.
export const validateAvatarFile = (file: File): string | null => {
  if (!AVATAR_TYPES.includes(file.type)) return "La imagen tiene que ser JPG, PNG o WEBP";
  if (file.size > AVATAR_MAX_BYTES) return "La imagen no puede pesar más de 2 MB";
  return null;
};

const toBlob = (canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> =>
  new Promise((resolve) => canvas.toBlob(resolve, type, quality));

// Recorta el cuadrado central de la imagen, lo lleva a 512 × 512 y lo exporta como WEBP. Si el navegador no sabe
// generar WEBP (toBlob devuelve otro tipo, ej. PNG en Safari viejo), como JPG sobre el fondo oscuro de la app
// (JPG no tiene transparencia). El <img> ya aplica la orientación EXIF al dibujar: una foto de celular no queda
// acostada. Tira un Error si la imagen no se puede leer (archivo roto).
export async function cropAvatar(file: File): Promise<{ blob: Blob; filename: string }> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();

    const side = Math.min(image.naturalWidth, image.naturalHeight);
    const sx = (image.naturalWidth - side) / 2;
    const sy = (image.naturalHeight - side) / 2;

    const canvas = document.createElement("canvas");
    canvas.width = AVATAR_SIZE;
    canvas.height = AVATAR_SIZE;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Sin canvas 2D");
    context.imageSmoothingQuality = "high";
    context.drawImage(image, sx, sy, side, side, 0, 0, AVATAR_SIZE, AVATAR_SIZE);

    const webp = await toBlob(canvas, "image/webp", 0.9);
    if (webp?.type === "image/webp") return { blob: webp, filename: "avatar.webp" };

    const flat = document.createElement("canvas");
    flat.width = AVATAR_SIZE;
    flat.height = AVATAR_SIZE;
    const flatContext = flat.getContext("2d");
    if (!flatContext) throw new Error("Sin canvas 2D");
    flatContext.fillStyle = "#16161A"; // --color-surface
    flatContext.fillRect(0, 0, AVATAR_SIZE, AVATAR_SIZE);
    flatContext.drawImage(canvas, 0, 0);
    const jpeg = await toBlob(flat, "image/jpeg", 0.9);
    if (!jpeg) throw new Error("No se pudo exportar la imagen");
    return { blob: jpeg, filename: "avatar.jpg" };
  } finally {
    URL.revokeObjectURL(url);
  }
}
