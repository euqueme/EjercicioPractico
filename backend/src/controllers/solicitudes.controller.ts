import { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { SolicitudRepository } from '../repositories/solicitudes.repository';
import { BitacoraRepository } from '../repositories/bitacora.repository';
import { ErrorDB } from '../repositories/db-errors';
import { validate } from '../middlewares/validate.middleware';

/** Esquema de validación para crear una solicitud */
export const crearSolicitudSchema = z.object({
  nombre: z.string().min(1, 'El nombre es obligatorio').max(100),
  correo: z.string().email('Correo inválido').max(150),
  asunto: z.string().min(1, 'El asunto es obligatorio').max(200),
  mensaje: z.string().min(1, 'El mensaje es obligatorio'),
});

const idSchema = z.coerce.number().int().positive();

/** Convierte ErrorDB en respuesta HTTP con su statusCode */
function nextConEstado(error: unknown, next: NextFunction) {
  next(error);
}

export const solicitudesController = {
  /** POST /api/solicitudes */
  async crear(req: Request, res: Response, next: NextFunction) {
    try {
      const data = crearSolicitudSchema.parse(req.body);
      const solicitud = await SolicitudRepository.crear({
        ...data,
        nombre: data.nombre.trim(),
        correo: data.correo.trim().toLowerCase(),
        asunto: data.asunto.trim(),
      });
      res.status(201).json(solicitud);
    } catch (error) {
      nextConEstado(error, next);
    }
  },

  /** GET /api/solicitudes?page=1&limit=10 */
  async listar(req: Request, res: Response, next: NextFunction) {
    try {
      const page = Math.max(1, parseInt(String(req.query.page)) || 1);
      const limit = Math.min(100, Math.max(1, parseInt(String(req.query.limit)) || 10));
      res.json(await SolicitudRepository.listar(page, limit));
    } catch (error) {
      nextConEstado(error, next);
    }
  },

  /** GET /api/solicitudes/:id */
  async obtenerPorId(req: Request, res: Response, next: NextFunction) {
    try {
      const id = idSchema.parse(req.params.id);
      const solicitud = await SolicitudRepository.obtenerPorId(id);
      if (!solicitud) {
        throw new ErrorDB('Solicitud no encontrada', 404);
      }
      res.json(solicitud);
    } catch (error) {
      nextConEstado(error, next);
    }
  },

  /** GET /api/solicitudes/:id/bitacora — historial de envíos */
  async bitacora(req: Request, res: Response, next: NextFunction) {
    try {
      const id = idSchema.parse(req.params.id);
      const solicitud = await SolicitudRepository.obtenerPorId(id);
      if (!solicitud) {
        throw new ErrorDB('Solicitud no encontrada', 404);
      }
      res.json(await BitacoraRepository.obtenerPorSolicitudId(id));
    } catch (error) {
      nextConEstado(error, next);
    }
  },

  /** DELETE /api/solicitudes/:id */
  async eliminar(req: Request, res: Response, next: NextFunction) {
    try {
      const id = idSchema.parse(req.params.id);
      const solicitud = await SolicitudRepository.obtenerPorId(id);
      if (!solicitud) {
        throw new ErrorDB('Solicitud no encontrada', 404);
      }
      // ON DELETE CASCADE borra también su bitácora
      await SolicitudRepository.eliminar(id);
      res.status(204).send();
    } catch (error) {
      nextConEstado(error, next);
    }
  },
};

export { validate };
