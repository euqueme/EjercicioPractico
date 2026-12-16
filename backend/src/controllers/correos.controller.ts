import { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { pool } from '../config/database';
import { SolicitudRepository } from '../repositories/solicitudes.repository';
import { registrarResultadoEnvio } from '../services/envios.service';
import { BitacoraRepository } from '../repositories/bitacora.repository';
import { correosService, ResultadoEnvio } from '../services/correos.service';

const crearSolicitudSchema = z.object({
  nombre: z.string().min(1).max(100),
  correo: z.string().email().max(150),
  asunto: z.string().min(1).max(200),
  mensaje: z.string().min(1),
});

export const correosController = {
  /**
   * POST /api/correos
   * Registra la solicitud (PENDIENTE), envía vía API externa
   * y persiste estado + bitácora dentro de una TRANSACCIÓN.
   */
  async crearYEnviar(req: Request, res: Response, next: NextFunction) {
    try {
      const data = crearSolicitudSchema.parse(req.body);
      const solicitud = await SolicitudRepository.crear(data);

      const resultado: ResultadoEnvio = await correosService.enviarSolicitud({
        id: solicitud.id,
        nombre: solicitud.nombre,
        correo: solicitud.correo,
        asunto: solicitud.asunto,
        mensaje: solicitud.mensaje,
      });

      // Transacción: estado + bitácora se guardan juntos o no se guardan
      await registrarResultadoEnvio({
        solicitudId: solicitud.id,
        respuestaApi: resultado.respuesta,
        codigoHttp: resultado.codigoHttp,
        estadoResultado: resultado.ok ? 'ENVIADO' : 'ERROR',
      });

      res.status(201).json({
        ...solicitud,
        estado_correo: resultado.ok ? 'ENVIADO' : 'ERROR',
      });
    } catch (error) {
      next(error);
    }
  },

  /**
   * POST /api/correos/reintentar/:solicitudId
   * Reintenta el envío de una solicitud existente (hasta 3 intentos).
   */
  async reintentar(req: Request, res: Response, next: NextFunction) {
    try {
      const id = z.coerce.number().int().positive().parse(req.params.solicitudId);
      const solicitud = await SolicitudRepository.obtenerPorId(id);
      if (!solicitud) {
        res.status(404).json({ error: 'Solicitud no encontrada' });
        return;
      }

      const resultado: ResultadoEnvio = await correosService.reintentar({
        id: solicitud.id,
        nombre: solicitud.nombre,
        correo: solicitud.correo,
        asunto: solicitud.asunto,
        mensaje: solicitud.mensaje,
      });

      await registrarResultadoEnvio({
        solicitudId: solicitud.id,
        respuestaApi: resultado.respuesta,
        codigoHttp: resultado.codigoHttp,
        estadoResultado: resultado.ok ? 'ENVIADO' : 'ERROR',
      });

      res.json({
        id: solicitud.id,
        estado_correo: resultado.ok ? 'ENVIADO' : 'ERROR',
        codigoHttp: resultado.codigoHttp,
      });
    } catch (error) {
      next(error);
    }
  },

  /** GET /api/correos/bitacora/:solicitudId */
  async bitacora(req: Request, res: Response, next: NextFunction) {
    try {
      const solicitudId = z.coerce.number().int().positive().parse(req.params.solicitudId);
      res.json(await BitacoraRepository.obtenerPorSolicitudId(solicitudId));
    } catch (error) {
      next(error);
    }
  },

  /** GET /api/correos/pendientes */
  async pendientes(_req: Request, res: Response, next: NextFunction) {
    try {
      const { rows } = await pool.query(
        'SELECT id, nombre, correo, asunto, mensaje FROM solicitudes WHERE estado_correo = $1 ORDER BY creado_en',
        ['PENDIENTE']
      );
      res.json(rows);
    } catch (error) {
      next(error);
    }
  },
};
