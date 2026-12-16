/**
 * Excepciones de dominio del backend.
 * Extienden Error con un statusCode HTTP para que el error handler
 * las traduzca directamente en respuestas coherentes.
 */

export class DomainError extends Error {
  readonly statusCode: number;

  constructor(message: string, statusCode: number) {
    super(message);
    this.name = new.target.name;
    this.statusCode = statusCode;
  }
}

/** Datos de entrada inválidos (Zod o reglas de negocio) → 400 */
export class ValidationError extends DomainError {
  readonly detalles?: unknown;

  constructor(message: string, detalles?: unknown) {
    super(message, 400);
    this.detalles = detalles;
  }
}

/** Recurso inexistente → 404 */
export class NotFoundError extends DomainError {
  constructor(message = 'Recurso no encontrado') {
    super(message, 404);
  }
}

/** Conflicto de estado (ej. reintentar una solicitud que no está en ERROR) → 409 */
export class ConflictError extends DomainError {
  constructor(message = 'Conflicto de estado') {
    super(message, 409);
  }
}
