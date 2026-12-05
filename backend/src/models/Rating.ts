// Modelo Mongoose de la entidad Rating (PLAN §1.2): lo que cada usuario hace con un título (la vi, me gusta,
// puntaje, para ver, reseña, "No me interesa"). Se expone como /api/calificaciones. Una por usuario, título y temporada (DF07:
// season null = la serie o película completa; un número = esa temporada de una serie).
import { Schema, model, Document, Model, Types } from "mongoose";
import { REVIEW_MAX, SCORE_MAX, SCORE_MIN } from "../schemas/rating.schema.js";

export interface IRating {
  userId: string; // id del usuario de Better Auth (lo pone el server, nunca viene en el body)
  titleId: Types.ObjectId; // → Title
  season: number | null;
  score?: number; // 0,5 a 5 en pasos de 0,5; opcional
  watched: boolean; // "La vi"
  liked: boolean; // "Me gusta"
  watchlist: boolean; // "Para ver"
  // "No me interesa" del Modo deslizar (DF51): no es una calificación, solo evita que el título vuelva a salir.
  // Nunca convive con una marca (vista, me gusta, para ver, puntaje o reseña) y no se muestra ni se cuenta.
  dismissed: boolean;
  review?: string;
  hasSpoilers: boolean;
  watchedAt: Date | null; // cuándo la vio (hoy por defecto al marcar "La vi")
  // Baja lógica (DF10): el admin oculta una reseña (moderación) y la puede restaurar.
  active: boolean;
  deletedAt: Date | null;
}

export interface IRatingDocument extends IRating, Document {
  _id: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const ratingSchema = new Schema<IRatingDocument>(
  {
    userId: { type: String, required: true, index: true },
    titleId: { type: Schema.Types.ObjectId, ref: "Title", required: true, index: true },
    season: { type: Number, default: null, min: 0 },
    score: {
      type: Number,
      min: SCORE_MIN,
      max: SCORE_MAX,
      // Respaldo de la regla de Zod: solo múltiplos de 0,5.
      validate: { validator: (value: number) => Number.isInteger(value * 2), message: "Puntaje en pasos de 0,5" },
    },
    watched: { type: Boolean, default: false },
    liked: { type: Boolean, default: false },
    watchlist: { type: Boolean, default: false },
    dismissed: { type: Boolean, default: false },
    review: { type: String, trim: true, maxlength: REVIEW_MAX },
    hasSpoilers: { type: Boolean, default: false },
    watchedAt: { type: Date, default: null },
    active: { type: Boolean, default: true, index: true },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true, versionKey: false }
);

// Una sola calificación por usuario, título y temporada (null cuenta como un valor más: una para el título
// completo y una por cada temporada). El upsert del PUT se apoya en esto.
ratingSchema.index({ userId: 1, titleId: 1, season: 1 }, { unique: true });
// Reseñas recientes de un título (el detalle) y el resumen de la comunidad.
ratingSchema.index({ titleId: 1, season: 1, createdAt: -1 });

const Rating: Model<IRatingDocument> = model<IRatingDocument>("Rating", ratingSchema);

export default Rating;
