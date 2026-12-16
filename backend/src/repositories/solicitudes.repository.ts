import { query } from '../config/database';

/** Modelo de dominio de una solicitud */
export interface Solicitud {
  id: number;
  nombre: string;
  correo: string;
  asunto: string;
  mensaje: string;
  estado_correo: 'PENDIENTE' | 'ENVIADO' | 'ERROR';
  creado_en: Date;
}

const CAMPOS = 'id, nombre, correo, asunto, mensaje, estado_correo, creado_en';

/** Datos necesarios para insertar una solicitud */
export interface NuevaSolicitud {
  nombre: string;
  correo: string;
  asunto: string;
  mensaje: string;
}

export const solicitudesRepository = {
  async crear(data: NuevaSolicitud): Promise<Solicitud> {
    const sql = `
      INSERT INTO solicitudes (nombre, correo, asunto, mensaje)
      VALUES ($1, $2, $3, $4)
      RETURNING ${CAMPOS}`;
    const { rows } = await query<Solicitud>(sql, [
      data.nombre,
      data.correo,
      data.asunto,
      data.mensaje,
    ]);
    return rows[0];
  },

  async listar(): Promise<Solicitud[]> {
    const { rows } = await query<Solicitud>(
      `SELECT ${CAMPOS} FROM solicitudes ORDER BY creado_en DESC`
    );
    return rows;
  },

  async buscarPorId(id: number): Promise<Solicitud | null> {
    const { rows } = await query<Solicitud>(
      `SELECT ${CAMPOS} FROM solicitudes WHERE id = $1`,
      [id]
    );
    return rows[0] ?? null;
  },

  async actualizarEstado(
    id: number,
    estado: Solicitud['estado_correo']
  ): Promise<Solicitud | null> {
    const { rows } = await query<Solicitud>(
      `UPDATE solicitudes SET estado_correo = $2 WHERE id = $1 RETURNING ${CAMPOS}`,
      [id, estado]
    );
    return rows[0] ?? null;
  },

  async eliminar(id: number): Promise<boolean> {
    const result = await query('DELETE FROM solicitudes WHERE id = $1', [id]);
    return (result.rowCount ?? 0) > 0;
  },
};
