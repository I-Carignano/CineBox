// Modelo Mongoose de la entidad Title (PLAN §1.1): películas y series del catálogo. Se expone como /api/titulos.
// Reemplaza al Movie del TP2 (F3). Los títulos vienen de TMDB (source "tmdb", con tmdbId) o se cargan a mano
// (source "manual", tmdbId null). No tiene "disponible": todo título es del catálogo para calificar.
import { Schema, model, Document, Model, Types } from "mongoose";
import { platformHomepage } from "../lib/streaming-platforms.js";
import {
  TITLE_GENRES,
  TITLE_SOURCES,
  TITLE_TYPES,
  TitleGenre,
  TitleSource,
  TitleType,
} from "../schemas/title.schema.js";

export interface ICastMember {
  name: string;
  character?: string;
  profileUrl?: string | null; // foto de TMDB (w185); null si no tiene
}

export interface ISeason {
  number: number;
  name?: string;
  episodeCount?: number;
  airDate?: Date;
}

export interface IProvider {
  name: string;
  logoUrl?: string;
  providerId?: number; // id de la plataforma en TMDB (DF74): con él se busca la home en lib/streaming-platforms
}

export interface ITitle {
  type: TitleType;
  title: string;
  originalTitle?: string;
  overview?: string;
  releaseDate?: Date; // series: primer episodio
  runtimeMinutes?: number; // series: duración media del episodio
  genres: TitleGenre[];
  directors: string[]; // series: creadores
  cast: ICastMember[]; // top 10
  posterUrl?: string;
  backdropUrl?: string;
  tmdbId: number | null; // null en las altas manuales
  tmdbRating?: number; // 0–10, informativo
  popularity?: number; // popularidad de TMDB; la guardan el import y resync:tmdb (los manuales no tienen)
  tmdbVotes?: number; // cantidad de votos detrás de tmdbRating (DF63): un 9 con 12 votos no es un "mejor"
  // Clasificación por edad (DF63): el texto de TMDB (Argentina o, si no hay, Estados Unidos; ej.: "+13", "PG-13",
  // "TV-14") y la edad mínima normalizada (0, 7, 10, 13, 14, 16, 17 o 18). null = sin clasificación.
  certification?: string;
  minAge?: number | null;
  keywords: string[]; // palabras clave de TMDB (en inglés), hasta 15
  similarTmdbIds: number[]; // ids de TMDB de las "recomendadas" (del mismo tipo), hasta 10
  // Otros nombres con los que se lo conoce (DF68): títulos alternativos de TMDB para US, GB, ES, MX y AR, sin repetir
  // el título ni el original, hasta 10. Solo para encontrarlo por nombre ("Seven" → "Se7en"); no se muestran.
  alternativeTitles: string[];
  seasons: ISeason[]; // solo series
  providersAR: IProvider[]; // dónde verla en Argentina
  // Página "dónde ver" de TMDB para Argentina (results.AR.link de watch/providers, DF74). null si TMDB no tiene datos
  // de Argentina o es un alta manual.
  watchLink?: string | null;
  originalLanguage?: string; // ISO 639-1 del idioma original, ej.: "en"
  originCountries: string[]; // países de origen en español, ej.: ["Estados Unidos"]
  networks: string[]; // series: cadenas o plataformas que la emiten (ej.: "HBO"); películas: vacío
  source: TitleSource;
  featured: boolean; // carrusel de destacadas
  // Baja lógica (DF27): active=false + deletedAt.
  active: boolean;
  deletedAt: Date | null;
  createdBy: string | null; // id del admin que lo cargó (manuales); null si lo trajo el sistema desde TMDB
}

export interface ITitleDocument extends ITitle, Document {
  _id: Types.ObjectId;
}

// Subdocumentos sin _id propio: son datos del título, no entidades.
const castSchema = new Schema<ICastMember>(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    character: { type: String, trim: true, maxlength: 150 },
    profileUrl: { type: String, trim: true, default: null },
  },
  { _id: false },
);

const seasonSchema = new Schema<ISeason>(
  {
    number: { type: Number, required: true, min: 0 },
    name: { type: String, trim: true, maxlength: 150 },
    episodeCount: { type: Number, min: 0 },
    airDate: { type: Date },
  },
  { _id: false },
);

const providerSchema = new Schema<IProvider>(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    logoUrl: { type: String, trim: true },
    providerId: { type: Number, min: 1 },
  },
  // homepage (DF74) no se guarda: es un virtual que sale del providerId y del mapa de lib/streaming-platforms. Con
  // virtuals en el JSON, la respuesta de un título trae `homepage` en cada plataforma (null si no está en el mapa).
  { _id: false, id: false, toJSON: { virtuals: true }, toObject: { virtuals: true } },
);
providerSchema.virtual("homepage").get(function (this: IProvider) {
  return platformHomepage(this.providerId);
});

const titleSchema = new Schema<ITitleDocument>(
  {
    type: { type: String, required: true, enum: TITLE_TYPES, index: true },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    originalTitle: { type: String, trim: true, maxlength: 200 },
    overview: { type: String, trim: true, maxlength: 5000 },
    releaseDate: { type: Date },
    runtimeMinutes: { type: Number, min: 1, max: 1000 },
    genres: { type: [String], enum: TITLE_GENRES, default: [], index: true },
    directors: { type: [String], default: [] },
    cast: { type: [castSchema], default: [] },
    posterUrl: { type: String, trim: true },
    backdropUrl: { type: String, trim: true },
    tmdbId: { type: Number, default: null },
    tmdbRating: { type: Number, min: 0, max: 10 },
    popularity: { type: Number, min: 0 }, // no se manda por la API: es un dato de TMDB
    tmdbVotes: { type: Number, min: 0 },
    certification: { type: String, trim: true, maxlength: 30 },
    minAge: { type: Number, min: 0, max: 21, default: null },
    keywords: { type: [String], default: [] },
    similarTmdbIds: { type: [Number], default: [] },
    alternativeTitles: { type: [String], default: [] },
    seasons: { type: [seasonSchema], default: [] },
    providersAR: { type: [providerSchema], default: [] },
    watchLink: { type: String, trim: true, default: null },
    originalLanguage: { type: String, trim: true, lowercase: true, maxlength: 10 },
    originCountries: { type: [String], default: [] },
    networks: { type: [String], default: [] },
    // Los defaults viven acá y no en Zod: así un PATCH parcial no pisa el valor guardado.
    source: { type: String, enum: TITLE_SOURCES, default: "manual" },
    featured: { type: Boolean, default: false, index: true },
    active: { type: Boolean, default: true, index: true },
    deletedAt: { type: Date, default: null },
    createdBy: { type: String, default: null, index: true },
  },
  // versionKey: false oculta __v de las respuestas.
  { timestamps: true, versionKey: false },
);

// Un mismo título de TMDB no se puede cargar dos veces (DF13: la búsqueda bajo demanda lo cachea una sola vez).
// Índice parcial: solo aplica cuando tmdbId es un número, así las altas manuales (tmdbId null) no chocan entre sí.
titleSchema.index(
  { type: 1, tmdbId: 1 },
  { unique: true, partialFilterExpression: { tmdbId: { $type: "number" } } },
);

// Los tres órdenes de Descubrir (popular, puntaje y recientes, DF56) con _id de desempate: el sort sale del índice. Y
// las plataformas, para el filtro ?provider=.
titleSchema.index({ popularity: -1, _id: 1 });
titleSchema.index({ tmdbRating: -1, _id: 1 });
titleSchema.index({ releaseDate: -1, _id: 1 });
titleSchema.index({ "providersAR.name": 1 });

// Índice de texto en título y título original. default_language "none": sin stemming ni palabras vacías,
// porque hay títulos en varios idiomas. La búsqueda del listado usa regex (encuentra palabras a medias, como
// "padri"); este índice queda para búsquedas por palabra completa ($text) cuando el catálogo crezca con TMDB.
titleSchema.index({ title: "text", originalTitle: "text" }, { default_language: "none" });

const Title: Model<ITitleDocument> = model<ITitleDocument>("Title", titleSchema);

export default Title;
