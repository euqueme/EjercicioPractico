import { Pool, PoolClient, QueryResult } from 'pg';
import dotenv from 'dotenv';
import path from 'path';

// Carga .env local y, si no existe, el de la raíz del proyecto
dotenv.config({ path: path.resolve(process.cwd(), '.env') });
dotenv.config({ path: path.resolve(process.cwd(), '../.env') });

/**
 * Pool de conexiones a PostgreSQL.
 * El pool se crea una sola vez (singleton) y gestiona
 * las conexiones de forma eficiente para toda la app.
 */
export const pool = new Pool({
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT || '5432', 10),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  max: 10,               // máximo de clientes en el pool
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
});

/**
 * Ejecuta una consulta usando el pool.
 */
export function query<T extends object>(
  text: string,
  params?: unknown[]
): Promise<QueryResult<T>> {
  return pool.query<T>(text, params);
}

/**
 * Ejecuta varias consultas dentro de una transacción.
 * Ejemplo:
 *   await withTransaction(async (client) => {
 *     await client.query('INSERT ...', [a]);
 *     await client.query('UPDATE ...', [b]);
 *   });
 */
export async function withTransaction<T>(
  callback: (client: PoolClient) => Promise<T>
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await callback(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Verifica la conexión ejecutando SELECT 1.
 * Usado por el healthcheck del backend.
 * Devuelve true si la BD responde, false en caso contrario.
 */
export async function checkDatabase(): Promise<boolean> {
  try {
    await query('SELECT 1');
    return true;
  } catch {
    return false;
  }
}

// Log de errores inesperados en clientes idle del pool
pool.on('error', (err) => {
  console.error('[db] Error inesperado en cliente idle del pool:', err.message);
});
