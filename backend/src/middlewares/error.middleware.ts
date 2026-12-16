import { NextFunction, Request, Response } from 'express';

/** Interfaz de respuesta de error de la API */
export interface ApiError extends Error {
  statusCode?: number;
}

/**
 * Middleware centralizado de manejo de errores.
 * Debe ser el último middleware montado.
 */
export function errorHandler(
  err: ApiError,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  const statusCode = err.statusCode ?? 500;
  if (statusCode >= 500) {
    console.error('[error]', err.stack || err.message);
  }
  res.status(statusCode).json({
    error: err.message || 'Error interno del servidor',
  });
}
