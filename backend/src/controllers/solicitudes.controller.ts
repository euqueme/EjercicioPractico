import { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { solicitudesService } from '../services/solicitudes.service';
import { validate } from '../middlewares/validate.middleware';
import { ApiError } from '../middlewares/error.middleware';

/** Esquema de validación para crear una solicitud */
const crearSolicitudSchema = z.object({
  nombre: z.string().min(1, 'El nombre es obligatorio').max(100),
  correo: z.string().email('Correo inválido').max(150),
  asunto: z.string().min(1, 'El asunto es obligatorio').max(200),
  mensaje: z.string().min(1, 'El mensaje es obligatorio'),
});

/** Identificador numérico positivo en los params */
const idSchema = z.coerce.number().int().positive();

export const solicitudesController = {
  async crear(req: Request, res: Response, next: NextFunction) {
    try {
      const data = crearSolicitudSchema.parse(req.body);
      const solicitud = await solicitudesService.crear(data);
      res.status(201).json(solicitud);
    } catch (error) {
      next(error);
    }
  },

  async listar(_req: Request, res: Response, next: NextFunction) {
    try {
      res.json(await solicitudesService.listar());
    } catch (error) {
      next(error);
    }
  },

  async obtenerPorId(req: Request, res: Response, next: NextFunction) {
    try {
      const id = idSchema.parse(req.params.id);
      const solicitud = await solicitudesService.obtenerPorId(id);
      if (!solicitud) {
        const err: ApiError = new Error('Solicitud no encontrada');
        err.statusCode = 404;
        throw err;
      }
      res.json(solicitud);
    } catch (error) {
      next(error);
    }
  },

  async eliminar(req: Request, res: Response, next: NextFunction) {
    try {
      const id = idSchema.parse(req.params.id);
      const ok = await solicitudesService.eliminar(id);
      if (!ok) {
        const err: ApiError = new Error('Solicitud no encontrada');
        err.statusCode = 404;
        throw err;
      }
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  },
};

export { crearSolicitudSchema, validate };
