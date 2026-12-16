import { NextFunction, Request, Response } from 'express';

/** Interfaz de respuesta de error de la API */
export interface ApiError extends Error {
  statusCode?: number;
}

/**
 * Middleware centralizado de manejo de errores.
 * Traduce DomainError (ValidationError, NotFoundError, ConflictError...)
 * y errores de Zod a su statusCode HTTP correspondiente.
 * Debe ser el último middleware montado.
 */
export function errorHandler(
  err: ApiError,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  // Errores de dominio con statusCode explícito (incluye ErrorDB y DomainError)
  const statusCode = err.statusCode ?? 500;

  const body: Record<string, unknown> = {
    error: err.message || 'Error interno del servidor',
  };

  // Detalles extra: ValidationError (Zod) y ZodError directo
  const conDetalles = err as { detalles?: unknown; issues?: unknown };
  if (conDetalles.detalles) body.detalles = conDetalles.detalles;
  if (conDetalles.issues) body.detalles = conDetalles.issues;

  if (statusCode >= 500) {
    console.error('[error]', err.stack || err.message);
  }

  res.status(statusCode).json(body);
}
