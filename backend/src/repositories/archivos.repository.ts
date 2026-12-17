import { PoolClient, QueryResult } from 'pg';
import { pool } from '../config/database';
import { mapearErrorDB } from './db-errors';

/**
 * Repositorio de la tabla `solicitud_archivos` (adjuntos de una solicitud).
 * El contenido se almacena en base64; consultas 100% parametrizadas.
 */

/** Adjunto persistido. content_base64 solo se devuelve en consultas internas. */
export interface ArchivoAdjunto {
  id: number;
  solicitud_id: number;
  filename: string;
  content_type: string;
  content_base64: string;
  creado_en: Date;
}

/** Datos para insertar un adjunto */
export interface NuevoArchivo {
  filename: string;
  contentType: string;
  contentBase64: string;
}

// Sin content_base64: para listados al cliente (peso innecesario)
const CAMPOS_PUBLICOS = 'id, solicitud_id, filename, content_type, creado_en' as const;
const CAMPOS_COMPLETOS = `${CAMPOS_PUBLICOS}, content_base64` as const;

export const ArchivosRepository = {
  /** Inserta un adjunto (participa en transacción si se pasa client). */
  async guardar(
    solicitudId: number,
    archivo: NuevoArchivo,
    client?: PoolClient
  ): Promise<ArchivoAdjunto> {
    const sql = `
      INSERT INTO solicitud_archivos (solicitud_id, filename, content_type, content_base64)
      VALUES ($1, $2, $3, $4)
      RETURNING ${CAMPOS_COMPLETOS}`;
    const params = [solicitudId, archivo.filename, archivo.contentType, archivo.contentBase64];

    try {
      const result: QueryResult<ArchivoAdjunto> = client
        ? await client.query<ArchivoAdjunto>(sql, params)
        : await pool.query<ArchivoAdjunto>(sql, params);
      if (!result.rows[0]) throw new Error('INSERT no devolvió fila');
      return result.rows[0];
    } catch (error) {
      throw mapearErrorDB(error, 'Error al guardar el adjunto');
    }
  },

  /** Inserta varios adjuntos de la misma solicitud en secuencia. */
  async guardarVarios(
    solicitudId: number,
    archivos: NuevoArchivo[],
    client?: PoolClient
  ): Promise<ArchivoAdjunto[]> {
    const guardados: ArchivoAdjunto[] = [];
    for (const archivo of archivos) {
      guardados.push(await this.guardar(solicitudId, archivo, client));
    }
    return guardados;
  },

  /** Adjuntos de una solicitud, con contenido (para reenvío). */
  async listarPorSolicitud(solicitudId: number, client?: PoolClient): Promise<ArchivoAdjunto[]> {
    const sql = `
      SELECT ${CAMPOS_COMPLETOS}
      FROM solicitud_archivos
      WHERE solicitud_id = $1
      ORDER BY id`;
    try {
      const result: QueryResult<ArchivoAdjunto> = client
        ? await client.query<ArchivoAdjunto>(sql, [solicitudId])
        : await pool.query<ArchivoAdjunto>(sql, [solicitudId]);
      return result.rows;
    } catch (error) {
      throw mapearErrorDB(error, 'Error al listar los adjuntos');
    }
  },

  /** Adjuntos de una solicitud SIN el contenido base64 (para el detalle HTTP). */
  async listarMetadatosPorSolicitud(
    solicitudId: number,
    client?: PoolClient
  ): Promise<Omit<ArchivoAdjunto, 'content_base64'>[]> {
    const sql = `
      SELECT ${CAMPOS_PUBLICOS}
      FROM solicitud_archivos
      WHERE solicitud_id = $1
      ORDER BY id`;
    try {
      const result: QueryResult<Omit<ArchivoAdjunto, 'content_base64'>> = client
        ? await client.query(sql, [solicitudId])
        : await pool.query(sql, [solicitudId]);
      return result.rows;
    } catch (error) {
      throw mapearErrorDB(error, 'Error al listar los adjuntos');
    }
  },
};
