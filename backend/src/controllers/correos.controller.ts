import { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { pool, withTransaction } from '../config/database';
import { bitacoraRepository } from '../repositories/bitacora.repository';
import { solicitudesRepository } from '../repositories/solicitudes.repository';
import { correosService, ResultadoEnvio } from '../services/correos.service';

/** Solicitud registrada se envía a la API externa de correos */
const crearSolicitudSchema = z.object({
  nombre: z.string().min(1).max(100),
  correo: z.string().email().max(150),
  asunto: z.string().min(1).max(200),
  mensaje: z.string().min(1),
});

export const correosController = {
  /**
   * POST /api/correos
   * Registra la solicitud (PENDIENTE) y dispara el envío,
   * actualizando estado y bitácora en una transacción.
   */
  async crearYEnviar(req: Request, res: Response, next: NextFunction) {
    try {
      const data = crearSolicitudSchema.parse(req.body);
      const solicitud = await solicitudesRepository.crear(data);

      const resultado: ResultadoEnvio = await correosService.enviar({
        id: solicitud.id,
        correo: solicitud.correo,
        asunto: solicitud.asunto,
        mensaje: solicitud.mensaje,
      });

      // Transacción: actualizar estado + registrar bitácora de forma atómica
      await withTransaction(async (client) => {
        await client.query(
          'UPDATE solicitudes SET estado_correo = $1 WHERE id = $2',
          [resultado.exito ? 'ENVIADO' : 'ERROR', solicitud.id]
        );
        await client.query(
          'INSERT INTO bitacora_correos (solicitud_id, respuesta_api, codigo_http) VALUES ($1, $2::jsonb, $3)',
          [
            solicitud.id,
            resultado.respuestaApi ? JSON.stringify(resultado.respuestaApi) : null,
            resultado.codigoHttp,
          ]
        );
      });

      res.status(201).json({
        ...solicitud,
        estado_correo: resultado.exito ? 'ENVIADO' : 'ERROR',
      });
    } catch (error) {
      next(error);
    }
  },

  /** GET /api/correos/bitacora/:solicitudId */
  async bitacora(req: Request, res: Response, next: NextFunction) {
    try {
      const solicitudId = z.coerce.number().int().positive().parse(req.params.solicitudId);
      const registros = await bitacoraRepository.listarPorSolicitud(solicitudId);
      res.json(registros);
    } catch (error) {
      next(error);
    }
  },

  /** GET /api/correos/pendientes (sin uso actual, reservado para futuro worker) */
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
