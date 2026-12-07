// Límite de pedidos por usuario (F8, DF43): como máximo `max` en una ventana móvil de `windowMs`. En memoria: alcanza
// para el único servidor de Render; se reinicia con el proceso. Va siempre DESPUÉS de authMiddleware.
import { Request, Response, NextFunction } from "express";
import { sendError } from "../lib/http-errors.js";

export function userRateLimit({ max, windowMs }: { max: number; windowMs: number }) {
  const hits = new Map<string, number[]>(); // userId → momentos de sus últimos pedidos

  // Cada tanto se olvidan los usuarios que no volvieron, para que el Map no crezca para siempre.
  setInterval(() => {
    const limit = Date.now() - windowMs;
    for (const [userId, times] of hits)
      if (times.every((time) => time <= limit)) hits.delete(userId);
  }, windowMs).unref();

  return (req: Request, res: Response, next: NextFunction): void => {
    const userId = req.user!.id;
    const now = Date.now();
    const recent = (hits.get(userId) ?? []).filter((time) => time > now - windowMs);

    if (recent.length >= max) {
      const seconds = Math.max(1, Math.ceil((recent[0] + windowMs - now) / 1000));
      hits.set(userId, recent);
      res.setHeader("Retry-After", String(seconds));
      sendError(
        res,
        429,
        `Mandaste demasiados mensajes. Esperá ${seconds} segundos y probá de nuevo.`,
      );
      return;
    }

    hits.set(userId, [...recent, now]);
    next();
  };
}
