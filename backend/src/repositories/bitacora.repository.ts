import { PoolClient, QueryResult } from 'pg';
import { pool } from '../config/database';
import { mapearErrorDB } from './db-errors';
import type { EstadoCorreo } from './solicitudes.repository';

/**
 * Repositorio de la tabla `bitacora_correos`.
 * Consultas 100% parametrizadas.
 */

export interface BitacoraCorreo {
  id: number;
  solicitud_id: number;
  respuesta_api: Record<string, unknown> | null;
  codigo_http: number | null;
  fecha_envio: Date;
}

/** Parámetros de registro de un envío */
export interface RegistroEnvio {
  solicitudId: number;
  respuestaApi?: Record<string, unknown> | null;
  codigoHttp?: number | null;
  /** Estado resultante para actualizar en la solicitud (usado dentro de transacción) */
  estadoResultado?: EstadoCorreo;
}

const CAMPOS = 'id, solicitud_id, respuesta_api, codigo_http, fecha_envio' as const;

export const BitacoraRepository = {
  /**
   * Registra el resultado de un envío de correo.
   * Si se pasa `client` (transacción externa), la inserción participa en ella;
   * si no, se ejecuta de forma autónoma en el pool.
   * El objeto respuestaApi se serializa explícitamente y se castea a ::jsonb.
   */
  async registrar(
    entry: RegistroEnvio,
    client?: PoolClient
  ): Promise<BitacoraCorreo> {
    const sql = `
      INSERT INTO bitacora_correos (solicitud_id, respuesta_api, codigo_http)
      VALUES ($1, $2::jsonb, $3)
      RETURNING ${CAMPOS}`;
    const params = [
      entry.solicitudId,
      entry.respuestaApi ? JSON.stringify(entry.respuestaApi) : null,
      entry.codigoHttp ?? null,
    ];

    try {
      const result: QueryResult<BitacoraCorreo> = client
        ? await client.query<BitacoraCorreo>(sql, params)
        : await pool.query<BitacoraCorreo>(sql, params);
      if (!result.rows[0]) throw new Error('INSERT no devolvió fila');
      return result.rows[0];
    } catch (error) {
      // 23503 aquí significa que la solicitud_id no existe
      throw mapearErrorDB(error, 'Error al registrar en la bitácora');
    }
  },

  /**
   * Devuelve el historial de envíos de una solicitud, del más reciente al más antiguo.
   * Lista vacía si la solicitud no tiene envíos registrados.
   */
  async obtenerPorSolicitudId(
    solicitudId: number,
    client?: PoolClient
  ): Promise<BitacoraCorreo[]> {
    const sql = `
      SELECT ${CAMPOS}
      FROM bitacora_correos
      WHERE solicitud_id = $1
      ORDER BY fecha_envio DESC`;
    try {
      const result: QueryResult<BitacoraCorreo> = client
        ? await client.query<BitacoraCorreo>(sql, [solicitudId])
        : await pool.query<BitacoraCorreo>(sql, [solicitudId]);
      return result.rows;
    } catch (error) {
      throw mapearErrorDB(error, 'Error al consultar la bitácora');
    }
  },
};
