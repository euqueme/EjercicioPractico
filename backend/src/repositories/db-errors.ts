/**
 * Traducción de errores de PostgreSQL a errores de dominio legibles.
 * Códigos de error PG relevantes: https://www.postgresql.org/docs/current/errcodes-appendix.html
 */

/** Error de dominio con statusCode HTTP sugerido */
export class ErrorDB extends Error {
  readonly statusCode: number;
  readonly codigoPG?: string;

  constructor(message: string, statusCode = 500, codigoPG?: string) {
    super(message);
    this.name = 'ErrorDB';
    this.statusCode = statusCode;
    this.codigoPG = codigoPG;
  }
}

const MENSAJES: Record<string, { mensaje: string; statusCode: number }> = {
  '23505': { mensaje: 'Registro duplicado', statusCode: 409 },            // unique_violation
  '23503': { mensaje: 'Referencia a registro inexistente', statusCode: 409 }, // foreign_key_violation
  '23514': { mensaje: 'Valor fuera de las restricciones definidas', statusCode: 400 }, // check_violation
  '23502': { mensaje: 'Falta un campo obligatorio', statusCode: 400 },    // not_null_violation
  '22P02': { mensaje: 'Identificador inválido', statusCode: 400 },        // invalid_text_representation (ej. id no numérico)
  '08006': { mensaje: 'Conexión a la base de datos fallida', statusCode: 503 }, // connection_failure
  '40001': { mensaje: 'Conflicto de serialización, reintente', statusCode: 409 }, // serialization_failure
  '40P01': { mensaje: 'Deadlock detectado, reintente', statusCode: 409 }, // deadlock_detected
};

/**
 * Envuelve un error del driver `pg` en ErrorDB con mensaje/HTTP legibles.
 * Los códigos no mapeados salen como 500 con el mensaje genérico indicado.
 */
export function mapearErrorDB(error: unknown, mensajeGenerico: string): ErrorDB {
  if (error instanceof ErrorDB) return error;

  const pgError = error as { code?: string; message?: string };
  const mapeado = pgError?.code ? MENSAJES[pgError.code] : undefined;

  console.error(
    `[db] ${mensajeGenerico}`,
    pgError?.code ? `(PG ${pgError.code})` : '',
    pgError?.message ?? error
  );

  if (mapeado) {
    return new ErrorDB(mapeado.mensaje, mapeado.statusCode, pgError.code);
  }
  return new ErrorDB(mensajeGenerico, 500, pgError?.code);
}
