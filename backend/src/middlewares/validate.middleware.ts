import { NextFunction, Request, Response } from 'express';
import { ZodError, ZodSchema } from 'zod';

/**
 * Middleware genérico de validación con Zod.
 * Valida req.body contra el esquema dado; si falla,
 * responde 400 con el detalle de errores.
 */
export function validate(schema: ZodSchema) {
  return (req: Request, res: Response, next: NextFunction) => {
    try {
      req.body = schema.parse(req.body);
      next();
    } catch (error) {
      if (error instanceof ZodError) {
        res.status(400).json({
          error: 'Datos de entrada inválidos',
          detalles: error.issues.map((i) => ({
            campo: i.path.join('.'),
            mensaje: i.message,
          })),
        });
        return;
      }
      next(error);
    }
  };
}
