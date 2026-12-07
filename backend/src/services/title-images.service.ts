// Imágenes de los títulos cargados a mano en R2 (F7, DF39). Póster 500 × 750 (2:3) y backdrop 1280 × 720 (16:9).
// El archivo que llega se re-codifica SIEMPRE con sharp: recorte "cover" (llena el tamaño sin deformar), WEBP y,
// como efecto, sin los metadatos EXIF del original (ubicación GPS de las fotos de celular).
// Clave de cada imagen: titulos/<id>/<poster|backdrop>-<timestamp>.webp. El timestamp cambia en cada subida (la URL
// nueva no queda vieja en ninguna caché) y el prefijo con el id sirve para saber si una URL es nuestra y de ese
// título: una URL de TMDB o de otro sitio nunca se borra.
import sharp from "sharp";
import {
  deleteObject,
  deletePrefix,
  keyFromPublicUrl,
  publicUrlFor,
  putObject,
  r2Enabled,
} from "../lib/r2.js";

export const TITLE_IMAGE_MAX_BYTES = 5 * 1024 * 1024; // 5 MB

export const TITLE_IMAGE_KINDS = ["poster", "backdrop"] as const;
export type TitleImageKind = (typeof TITLE_IMAGE_KINDS)[number];

// Tamaño final y campo del título que guarda la URL de cada tipo.
const KIND_CONFIG = {
  poster: { width: 500, height: 750, field: "posterUrl" },
  backdrop: { width: 1280, height: 720, field: "backdropUrl" },
} as const;

export const titleImageField = (kind: TitleImageKind): "posterUrl" | "backdropUrl" =>
  KIND_CONFIG[kind].field;

// Tope de píxeles de entrada: un PNG chico en bytes pero gigante en píxeles ocuparía mucha memoria al decodificarlo.
const MAX_INPUT_PIXELS = 50_000_000;

// Tira un Error si el archivo tiene cabecera de imagen pero está roto o no se puede decodificar.
export async function processTitleImage(kind: TitleImageKind, input: Buffer): Promise<Buffer> {
  const { width, height } = KIND_CONFIG[kind];
  return sharp(input, { limitInputPixels: MAX_INPUT_PIXELS })
    .rotate() // aplica la orientación EXIF antes de recortar: una foto de celular no queda acostada
    .resize(width, height, { fit: "cover", position: "centre" })
    .webp({ quality: 82 })
    .toBuffer();
}

const titlePrefix = (titleId: string): string => `titulos/${titleId}/`;

// Sube la imagen ya procesada y devuelve su URL pública (lo único que se guarda en Mongo).
export async function uploadTitleImage(
  titleId: string,
  kind: TitleImageKind,
  webp: Buffer,
): Promise<{ key: string; url: string }> {
  const key = `${titlePrefix(titleId)}${kind}-${Date.now()}.webp`;
  await putObject(key, webp, "image/webp");
  return { key, url: publicUrlFor(key) };
}

// Clave en R2 de la imagen actual del título, si es nuestra. Una URL de TMDB (o cualquier otra) da null: no se borra.
export const ownTitleImageKey = (
  titleId: string,
  imageUrl: string | null | undefined,
): string | null => keyFromPublicUrl(imageUrl, titlePrefix(titleId));

export async function deleteTitleImageObject(key: string): Promise<void> {
  await deleteObject(key);
}

// Baja física del título: borra todas sus imágenes de R2 (también alguna que quedó huérfana). Mejor esfuerzo: si R2
// falla se loguea y se sigue, porque el título ya no existe y no hay nada que reintentar desde la API.
export async function deleteTitleImagesOf(titleId: string): Promise<void> {
  if (!r2Enabled) return;
  try {
    await deletePrefix(titlePrefix(titleId));
  } catch (error) {
    console.error(
      `[titulos] no se pudieron borrar de R2 las imágenes del título ${titleId}:`,
      error,
    );
  }
}
