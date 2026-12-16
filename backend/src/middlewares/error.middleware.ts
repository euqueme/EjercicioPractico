import { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { ValidationError, DomainError } from '../errors/domain.errors';

/** Interfaz de respuesta de error de la API */
export interface ApiError extends Error {
  statusCode?: number;
}

/**
 * Middleware centralizado de manejo de errores.
 * Debe ser el último middleware montado.
 *
 * Traduce:
 *   - ZodError             → 400 con detalles por campo
 *   - ValidationError      → 400 con mensajes claros por campo
 *   - NotFoundError        → 404
 *   - DomainError/ErrorDB  → su statusCode (409, 400, ...)
 *   - Error interno        → 500 con log legible (stack)
 */
export function errorHandler(
  err: ApiError,
  req: Request,
  res: Response,
  _next: NextFunction
): void {
  const timestamp = new Date().toISOString();
  const metodo = req.method;
  const ruta = req.originalUrl;

  // ---------- ZodError directo (p. ej. de un parse en controller) ----------
  if (err instanceof ZodError) {
    const detalles = err.issues.map((i) => ({
      campo: i.path.join('.') || 'body',
      mensaje: i.message,
    }));
    console.log(`${timestamp} ${metodo} ${ruta} 400 (validación)`);
    res.status(400).json({ error: 'Datos de entrada inválidos', detalles });
    return;
  }

  // ---------- Error de dominio ----------
  if (err instanceof DomainError) {
    const body: Record<string, unknown> = { error: err.message };

    if (err instanceof ValidationError) {
      body.detalles = err.detalles ?? [];
    }

    const nivel = err.statusCode >= 500 ? 'ERROR' : 'WARN';
    console.log(`${timestamp} [${nivel}] ${metodo} ${ruta} ${err.statusCode} - ${err.message}`);
    if (err.statusCode >= 500) console.error(err.stack);

    res.status(err.statusCode).json(body);
    return;
  }

  // ---------- Cualquier otro error con statusCode (p. ej. ErrorDB) ----------
  const statusCode = typeof err.statusCode === 'number' ? err.statusCode : 500;
  const esInterno = statusCode >= 500;

  // Log legible con timestamp, método, ruta y status
  const linea = `${timestamp} [${esInterno ? 'ERROR' : 'WARN'}] ${metodo} ${ruta} ${statusCode} - ${err.message || 'Error interno del servidor'}`;
  console.log(linea);
  if (esInterno) {
    console.error(err.stack || linea);
  }

  const body: Record<string, unknown> = {
    error: esInterno ? 'Error interno del servidor' : err.message || 'Error en la solicitud',
  };

  // Adjuntar detalles si vienen de un ErrorDB/objeto con detalles
  const conDetalles = err as { detalles?: unknown };
  if (conDetalles.detalles) body.detalles = conDetalles.detalles;

  res.status(statusCode).json(body);
}
