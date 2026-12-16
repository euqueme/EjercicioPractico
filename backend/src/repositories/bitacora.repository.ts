import { query } from '../config/database';

/** Entrada de la bitácora de envíos de correo */
export interface BitacoraCorreo {
  id: number;
  solicitud_id: number;
  respuesta_api: Record<string, unknown> | null;
  codigo_http: number | null;
  fecha_envio: Date;
}

export const bitacoraRepository = {
  async registrar(entry: {
    solicitudId: number;
    respuestaApi?: Record<string, unknown> | null;
    codigoHttp?: number | null;
  }): Promise<BitacoraCorreo> {
    const sql = `
      INSERT INTO bitacora_correos (solicitud_id, respuesta_api, codigo_http)
      VALUES ($1, $2::jsonb, $3)
      RETURNING id, solicitud_id, respuesta_api, codigo_http, fecha_envio`;
    const { rows } = await query<BitacoraCorreo>(sql, [
      entry.solicitudId,
      entry.respuestaApi ? JSON.stringify(entry.respuestaApi) : null,
      entry.codigoHttp ?? null,
    ]);
    return rows[0];
  },

  async listarPorSolicitud(solicitudId: number): Promise<BitacoraCorreo[]> {
    const { rows } = await query<BitacoraCorreo>(
      `SELECT id, solicitud_id, respuesta_api, codigo_http, fecha_envio
       FROM bitacora_correos WHERE solicitud_id = $1 ORDER BY fecha_envio DESC`,
      [solicitudId]
    );
    return rows;
  },
};
