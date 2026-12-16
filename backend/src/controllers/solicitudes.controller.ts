import { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { SolicitudService, crearSolicitudSchema } from '../services/solicitudes.service';

const idSchema = z.coerce.number().int().positive();
const querySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(10),
});

export const solicitudesController = {
  /** POST /api/solicitudes */
  async crear(req: Request, res: Response, next: NextFunction) {
    try {
      // El servicio valida con Zod y lanza ValidationError si falla
      const solicitud = await SolicitudService.crearSolicitud(req.body);
      res.status(201).json(solicitud);
    } catch (error) {
      next(error);
    }
  },

  /** GET /api/solicitudes?page=1&limit=10 */
  async listar(req: Request, res: Response, next: NextFunction) {
    try {
      const { page, limit } = querySchema.parse(req.query);
      res.json(await SolicitudService.listarSolicitudes(page, limit));
    } catch (error) {
      next(error);
    }
  },

  /** GET /api/solicitudes/:id → solicitud + bitácora */
  async obtenerDetalle(req: Request, res: Response, next: NextFunction) {
    try {
      const id = idSchema.parse(req.params.id);
      res.json(await SolicitudService.obtenerDetalle(id));
    } catch (error) {
      next(error);
    }
  },

  /** POST /api/solicitudes/:id/reintentar */
  async reintentar(req: Request, res: Response, next: NextFunction) {
    try {
      const id = idSchema.parse(req.params.id);
      res.json(await SolicitudService.reintentarEnvio(id));
    } catch (error) {
      next(error);
    }
  },
};

export { crearSolicitudSchema };
