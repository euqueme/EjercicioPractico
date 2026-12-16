import { PoolClient, QueryResult } from 'pg';
import { pool } from '../config/database';
import { mapearErrorDB } from './db-errors';

/**
 * Repositorio de la tabla `solicitudes`.
 * Todas las consultas usan placeholders ($1, $2, ...) — nunca SQL concatenado.
 */

// ---------- Tipos / modelos ----------
export type EstadoCorreo = 'PENDIENTE' | 'ENVIADO' | 'ERROR';

export interface Solicitud {
  id: number;
  nombre: string;
  correo: string;
  asunto: string;
  mensaje: string;
  estado_correo: EstadoCorreo;
  creado_en: Date;
}

export interface NuevaSolicitud {
  nombre: string;
  correo: string;
  asunto: string;
  mensaje: string;
}

/** Datos para actualizar el estado del correo */
export interface ActualizacionEstado {
  id: number;
  estado: EstadoCorreo;
}

/** Resultado paginado */
export interface PaginaSolicitudes {
  items: Solicitud[];
  total: number;
  page: number;
  limit: number;
  totalPaginas: number;
}

// Columnas explícitas para evitar SELECT * y blindar el mapeo
const CAMPOS = 'id, nombre, correo, asunto, mensaje, estado_correo, creado_en' as const;

/**
 * Ejecuta `callback` con un cliente del pool dentro de una transacción.
 * COMMIT si todo sale bien, ROLLBACK ante cualquier error, y SIEMPRE
 * libera la conexión al pool (finally), incluso si el rollback falla.
 *
 * Ejemplo de uso:
 *   await withTransaction(async (tx) => {
 *     await tx.query('UPDATE solicitudes SET estado_correo = $1 WHERE id = $2', ['ENVIADO', id]);
 *     await tx.query('INSERT INTO bitacora_correos (solicitud_id, respuesta_api) VALUES ($1, $2::jsonb)', [id, json]);
 *   });
 */
export async function withTransaction<T>(
  callback: (client: PoolClient) => Promise<T>
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const resultado = await callback(client);
    await client.query('COMMIT');
    return resultado;
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch (rollbackError) {
      // Si el ROLLBACK también falla, logueamos pero prevalece el error original
      console.error('[db] Error durante ROLLBACK:', rollbackError);
    }
    throw error;
  } finally {
    client.release();
  }
}

export const SolicitudRepository = {
  /**
   * Inserta una solicitud y devuelve la fila completa (RETURNING *).
   * Lanza ErrorDB con código legible si viola constraints (unicidad, NOT NULL...).
   */
  async crear(datos: NuevaSolicitud, client?: PoolClient): Promise<Solicitud> {
    const sql = `
      INSERT INTO solicitudes (nombre, correo, asunto, mensaje)
      VALUES ($1, $2, $3, $4)
      RETURNING *`;
    const params = [datos.nombre, datos.correo, datos.asunto, datos.mensaje];

    try {
      const result: QueryResult<Solicitud> = client
        ? await client.query<Solicitud>(sql, params)
        : await pool.query<Solicitud>(sql, params);
      if (!result.rows[0]) throw new Error('INSERT no devolvió fila');
      return result.rows[0];
    } catch (error) {
      throw mapearErrorDB(error, 'Error al crear la solicitud');
    }
  },

  /**
   * Listado paginado ordenado por fecha de creación descendente.
   * Ejecuta COUNT y SELECT en paralelo; total y páginas incluidos.
   */
  async listar(page = 1, limit = 10): Promise<PaginaSolicitudes> {
    // Sanitización defensiva de parámetros de paginación
    const pageSafe = Math.max(1, Math.floor(page) || 1);
    const limitSafe = Math.min(100, Math.max(1, Math.floor(limit) || 10));
    const offset = (pageSafe - 1) * limitSafe;

    // LIMIT/OFFSET también parametrizados (no interpolados)
    const sqlItems = `
      SELECT ${CAMPOS}
      FROM solicitudes
      ORDER BY creado_en DESC
      LIMIT $1 OFFSET $2`;
    const sqlCount = 'SELECT COUNT(*)::int AS total FROM solicitudes';

    try {
      const [resultItems, resultCount] = await Promise.all([
        pool.query<Solicitud>(sqlItems, [limitSafe, offset]),
        pool.query<{ total: number }>(sqlCount),
      ]);
      const total = resultCount.rows[0]?.total ?? 0;
      return {
        items: resultItems.rows,
        total,
        page: pageSafe,
        limit: limitSafe,
        totalPaginas: Math.max(1, Math.ceil(total / limitSafe)),
      };
    } catch (error) {
      throw mapearErrorDB(error, 'Error al listar las solicitudes');
    }
  },

  /** Busca por id; devuelve null si no existe (no lanza error por "no encontrado"). */
  async obtenerPorId(id: number, client?: PoolClient): Promise<Solicitud | null> {
    const sql = `SELECT ${CAMPOS} FROM solicitudes WHERE id = $1`;
    try {
      const result: QueryResult<Solicitud> = client
        ? await client.query<Solicitud>(sql, [id])
        : await pool.query<Solicitud>(sql, [id]);
      return result.rows[0] ?? null;
    } catch (error) {
      throw mapearErrorDB(error, 'Error al obtener la solicitud');
    }
  },

  /**
   * Actualiza solo el estado del correo.
   * Devuelve la fila actualizada, o null si el id no existe.
   */
  async actualizarEstadoCorreo(
    id: number,
    estado: EstadoCorreo,
    client?: PoolClient
  ): Promise<Solicitud | null> {
    const sql = `
      UPDATE solicitudes
      SET estado_correo = $2
      WHERE id = $1
      RETURNING *`;
    try {
      const result: QueryResult<Solicitud> = client
        ? await client.query<Solicitud>(sql, [id, estado])
        : await pool.query<Solicitud>(sql, [id, estado]);
      return result.rows[0] ?? null;
    } catch (error) {
      // El CHECK constraint rechazaría un estado inválido
      throw mapearErrorDB(error, 'Error al actualizar el estado de la solicitud');
    }
  },

  async eliminar(id: number, client?: PoolClient): Promise<boolean> {
    const sql = 'DELETE FROM solicitudes WHERE id = $1';
    try {
      const result = client
        ? await client.query(sql, [id])
        : await pool.query(sql, [id]);
      return (result.rowCount ?? 0) > 0;
    } catch (error) {
      throw mapearErrorDB(error, 'Error al eliminar la solicitud');
    }
  },
};
