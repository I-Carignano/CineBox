// Tipos de imagen que acepta la API (F7, DF38 y DF39): JPG, PNG y WEBP. Lo comparten la foto de perfil y las
// imágenes de los títulos. El tipo se decide por los primeros bytes del archivo, no por lo que diga el navegador.
export interface ImageType {
  mime: string;
  ext: string;
}

export const IMAGE_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const IMAGE_TYPE_MESSAGE = "La imagen tiene que ser JPG, PNG o WEBP";

// El mimetype y la extensión se pueden falsear. null = no es JPG, PNG ni WEBP.
export function detectImageType(buffer: Buffer): ImageType | null {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { mime: "image/jpeg", ext: "jpg" };
  }
  if (
    buffer.length >= 8 &&
    buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  ) {
    return { mime: "image/png", ext: "png" };
  }
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return { mime: "image/webp", ext: "webp" };
  }
  return null;
}
