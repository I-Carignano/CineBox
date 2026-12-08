// Schema del formulario de títulos del panel. Espeja las reglas de backend/src/schemas/title.schema.ts para
// los campos que se editan a mano. Los inputs entregan strings: "" = no cargado. Los números vacíos llegan
// como NaN (valueAsNumber) y también cuentan como no cargados.
// Elenco, temporadas, plataformas, póster y fondo no se editan acá (vienen de TMDB o se suben por archivo, DF39):
// el PUT los reenvía tal cual estaban.
import { z } from "zod";
import { GENRES, TITLE_TYPES } from "../lib/titles";
import type { Title, TitlePayload } from "../types/title";

// NaN (input vacío) o un número que cumpla la regla.
// (z.custom y no z.number().refine: Zod 4 rechaza NaN en z.number() con "expected number, received NaN", y un
// campo vacío tiene que poder guardarse.)
const optionalNumber = (rule: z.ZodNumber, message: string) =>
  z.custom<number>(
    (value) => typeof value === "number" && (Number.isNaN(value) || rule.safeParse(value).success),
    message,
  );

// "Lana Wachowski, Lilly Wachowski" -> ["Lana Wachowski", "Lilly Wachowski"]
const splitList = (value: string): string[] =>
  value
    .split(",")
    .map((name) => name.trim())
    .filter(Boolean);

export const titleSchema = z.object({
  type: z.enum(TITLE_TYPES, { error: "Elegí si es película o serie" }),
  title: z
    .string()
    .trim()
    .min(1, "El título es obligatorio")
    .max(200, "El título admite hasta 200 caracteres"),
  originalTitle: z.string().trim().max(200, "El título original admite hasta 200 caracteres"),
  releaseDate: z
    .string()
    .refine(
      (value) => value === "" || z.iso.date().safeParse(value).success,
      "La fecha no es válida: escribila como dd/mm/aaaa (por ejemplo, 31/03/1999)",
    ),
  runtimeMinutes: optionalNumber(
    z.number().int().min(1).max(1000),
    "La duración va de 1 a 1000 minutos, sin decimales",
  ),
  genres: z.array(z.enum(GENRES)).max(10, "Se admiten hasta 10 géneros"),
  // Separados por coma: "Lana Wachowski, Lilly Wachowski".
  directors: z
    .string()
    .trim()
    .refine((value) => splitList(value).length <= 20, "Se admiten hasta 20 nombres")
    .refine(
      (value) => splitList(value).every((name) => name.length <= 100),
      "Cada nombre admite hasta 100 caracteres",
    ),
  overview: z.string().trim().max(5000, "La sinopsis admite hasta 5000 caracteres"),
  tmdbRating: optionalNumber(z.number().min(0).max(10), "El puntaje de referencia va de 0 a 10"),
  featured: z.boolean(),
});

export type TitleFormValues = z.infer<typeof titleSchema>;

export const emptyTitle: TitleFormValues = {
  type: "movie",
  title: "",
  originalTitle: "",
  releaseDate: "",
  runtimeMinutes: NaN,
  genres: [],
  directors: "",
  overview: "",
  tmdbRating: NaN,
  featured: false,
};

// Del título guardado a los valores del formulario (la fecha del input es AAAA-MM-DD).
export const toTitleFormValues = (title: Title): TitleFormValues => ({
  type: title.type,
  title: title.title,
  originalTitle: title.originalTitle ?? "",
  releaseDate: title.releaseDate?.slice(0, 10) ?? "",
  runtimeMinutes: title.runtimeMinutes ?? NaN,
  genres: title.genres,
  directors: title.directors.join(", "),
  overview: title.overview ?? "",
  tmdbRating: title.tmdbRating ?? NaN,
  featured: title.featured,
});

const orUndefined = (value: string) => value || undefined;
const numberOrUndefined = (value: number) => (Number.isNaN(value) ? undefined : value);

// De los valores del formulario al body de POST / PUT. Se arma campo por campo (el backend es estricto y
// rechaza campos de más) y se omite lo vacío (PUT borra lo opcional que no viene: así se puede vaciar un
// campo). En una edición se conserva TAL CUAL lo que el formulario no toca (el PUT es reemplazo completo y
// borraría lo que no venga): elenco con sus fotos, temporadas, plataformas, idioma original, países, cadenas,
// tmdbId y origen. Una película no lleva temporadas.
export const toTitlePayload = (values: TitleFormValues, existing: Title | null): TitlePayload => ({
  type: values.type,
  title: values.title,
  originalTitle: orUndefined(values.originalTitle),
  overview: orUndefined(values.overview),
  releaseDate: orUndefined(values.releaseDate),
  runtimeMinutes: numberOrUndefined(values.runtimeMinutes),
  genres: values.genres,
  directors: splitList(values.directors),
  cast: (existing?.cast ?? []).map(({ name, character, profileUrl }) => ({
    name,
    character,
    profileUrl,
  })),
  // El póster y el fondo ya no se editan en el formulario (F7, DF39): se suben por archivo con sus propios
  // endpoints. Como el PUT es reemplazo completo y borraría lo que no venga, se reenvían las URLs TAL CUAL
  // están guardadas (de R2, de TMDB o externas). `existing` tiene que ser el título FRESCO (TitleManager lo
  // vuelve a pedir justo antes): si no, una imagen recién subida se pisaría con la URL vieja.
  posterUrl: existing?.posterUrl,
  backdropUrl: existing?.backdropUrl,
  tmdbRating: numberOrUndefined(values.tmdbRating),
  seasons:
    values.type === "series"
      ? (existing?.seasons ?? []).map(({ number, name, episodeCount, airDate }) => ({
          number,
          name,
          episodeCount,
          airDate: airDate?.slice(0, 10),
        }))
      : [],
  // Sin `homepage` (solo lectura, el servidor la rechaza); sí el providerId, para que el PUT no lo pierda (DF74).
  providersAR: (existing?.providersAR ?? []).map(({ name, logoUrl, providerId }) => ({
    name,
    logoUrl,
    providerId,
  })),
  ...(existing
    ? {
        tmdbId: existing.tmdbId,
        source: existing.source,
        originalLanguage: existing.originalLanguage,
        originCountries: existing.originCountries ?? [],
        networks: existing.networks ?? [],
      }
    : {}),
  featured: values.featured,
});
