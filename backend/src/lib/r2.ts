// Cliente de Cloudflare R2 (F7, DF38): almacenamiento de objetos compatible con S3, así que se usa el SDK de AWS
// apuntando al endpoint de la cuenta. En Mongo se guarda SOLO la URL pública (consigna); el archivo vive en R2.
// Las 5 variables se validan al arrancar: si falta alguna (o R2_PUBLIC_URL no es una URL), R2 queda desactivado,
// la subida responde 503 y el resto de la app anda igual. Nunca se loguean los valores, solo los nombres.
import {
  DeleteObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";

const R2_VARS = [
  "R2_ACCOUNT_ID",
  "R2_ACCESS_KEY_ID",
  "R2_SECRET_ACCESS_KEY",
  "R2_BUCKET",
  "R2_PUBLIC_URL",
] as const;

interface R2Config {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
  publicUrl: string; // sin "/" al final
}

function readConfig(): R2Config | null {
  const missing = R2_VARS.filter((name) => !process.env[name]?.trim());
  if (missing.length > 0) {
    console.warn(
      `[r2] desactivado: faltan ${missing.join(", ")}. La subida de imágenes responde 503.`,
    );
    return null;
  }
  const publicUrl = process.env.R2_PUBLIC_URL!.trim().replace(/\/+$/, "");
  if (!/^https?:\/\/[^/\s]+/.test(publicUrl)) {
    console.warn(
      "[r2] desactivado: R2_PUBLIC_URL no es una URL http(s). La subida de imágenes responde 503.",
    );
    return null;
  }
  return {
    accountId: process.env.R2_ACCOUNT_ID!.trim(),
    accessKeyId: process.env.R2_ACCESS_KEY_ID!.trim(),
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY!.trim(),
    bucket: process.env.R2_BUCKET!.trim(),
    publicUrl,
  };
}

const config = readConfig();

// true = las 5 variables están; la subida y el borrado de imágenes funcionan.
export const r2Enabled = config !== null;

const client = config
  ? new S3Client({
      region: "auto", // R2 no tiene regiones: "auto" es lo que pide Cloudflare
      endpoint: `https://${config.accountId}.r2.cloudflarestorage.com`,
      credentials: { accessKeyId: config.accessKeyId, secretAccessKey: config.secretAccessKey },
      // Las versiones nuevas del SDK mandan checksums que R2 no siempre acepta: solo cuando la operación lo exige.
      requestChecksumCalculation: "WHEN_REQUIRED",
      responseChecksumValidation: "WHEN_REQUIRED",
    })
  : null;

function requireClient(): { client: S3Client; config: R2Config } {
  if (!client || !config) throw new Error("R2 no está configurado");
  return { client, config };
}

// URL pública de un objeto: R2_PUBLIC_URL + "/" + clave (ej.: https://pub-xxx.r2.dev/avatars/<id>/<uuid>.webp).
export function publicUrlFor(key: string): string {
  return `${requireClient().config.publicUrl}/${key}`;
}

// La clave de un objeto NUESTRO a partir de su URL pública, solo si empieza con `prefix` (ej.: "avatars/<userId>/").
// Una foto de Google o GitHub, o la de otro usuario, da null: no es nuestra y no se toca.
export function keyFromPublicUrl(url: string | null | undefined, prefix: string): string | null {
  if (!url || !config) return null;
  const base = `${config.publicUrl}/`;
  if (!url.startsWith(base)) return null;
  const key = url.slice(base.length);
  return key.startsWith(prefix) && !key.includes("..") ? key : null;
}

export async function putObject(key: string, body: Buffer, contentType: string): Promise<void> {
  const { client, config } = requireClient();
  await client.send(
    new PutObjectCommand({
      Bucket: config.bucket,
      Key: key,
      Body: body,
      ContentType: contentType,
      // La clave lleva un uuid nuevo en cada subida: el archivo nunca cambia, se puede cachear para siempre.
      CacheControl: "public, max-age=31536000, immutable",
    }),
  );
}

export async function deleteObject(key: string): Promise<void> {
  const { client, config } = requireClient();
  await client.send(new DeleteObjectCommand({ Bucket: config.bucket, Key: key }));
}

// Borra todos los objetos con ese prefijo (ej.: los avatares de un usuario eliminado, incluso alguno que quedó
// huérfano). Uno por uno: son pocos y así no hace falta DeleteObjects (que exige checksum). Devuelve cuántos borró.
export async function deletePrefix(prefix: string): Promise<number> {
  const { client, config } = requireClient();
  let deleted = 0;
  let token: string | undefined;
  do {
    const page = await client.send(
      new ListObjectsV2Command({ Bucket: config.bucket, Prefix: prefix, ContinuationToken: token }),
    );
    for (const object of page.Contents ?? []) {
      if (!object.Key) continue;
      await client.send(new DeleteObjectCommand({ Bucket: config.bucket, Key: object.Key }));
      deleted++;
    }
    token = page.IsTruncated ? page.NextContinuationToken : undefined;
  } while (token);
  return deleted;
}
