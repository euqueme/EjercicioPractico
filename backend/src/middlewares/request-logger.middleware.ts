import { NextFunction, Request, Response } from 'express';

/**
 * Access log en consola: timestamp, método, ruta, status y duración.
 * Formato: 2026-12-16T22:30:00.000Z GET /api/solicitudes 200 12ms
 */
export function requestLogger(req: Request, res: Response, next: NextFunction): void {
  const inicio = Date.now();
  const timestamp = () => new Date().toISOString();

  // Se dispara cuando la respuesta termina de enviarse
  res.on('finish', () => {
    const duracion = Date.now() - inicio;
    console.log(
      `${timestamp()} ${req.method} ${req.originalUrl} ${res.statusCode} ${duracion}ms`
    );
  });

  next();
}
