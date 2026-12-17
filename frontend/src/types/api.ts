/**
 * Tipos compartidos de la API (backend Express).
 * Espejo de los modelos del backend: Solicitud, BitacoraCorreo.
 */

export type EstadoCorreo = 'PENDIENTE' | 'ENVIADO' | 'ERROR';

/** Adjunto tal como lo define el contrato B&B */
export interface Attachment {
  filename: string;
  contentType: string;
  contentBase64: string;
}

/** Solicitud tal como la devuelve el backend */
export interface Solicitud {
  id: number;
  nombre: string;
  correo: string;
  asunto: string;
  mensaje: string;
  estado_correo: EstadoCorreo;
  creado_en: string; // ISO date string desde JSON
}

/** Adjunto en el detalle (sin contenido base64, solo metadatos) */
export interface ArchivoMetadatos {
  id: number;
  solicitud_id: number;
  filename: string;
  content_type: string;
  creado_en: string;
}

/** Solicitud con su bitácora de envíos (respuesta de GET /api/solicitudes/:id) */
export interface SolicitudDetalle extends Solicitud {
  bitacora: BitacoraCorreo[];
  archivos: ArchivoMetadatos[];
}

/** Registro de la bitácora de envíos de correo */
export interface BitacoraCorreo {
  id: number;
  solicitud_id: number;
  respuesta_api: Record<string, unknown> | null;
  codigo_http: number | null;
  fecha_envio: string; // ISO date string desde JSON
}

/** Envoltorio estándar de respuestas paginadas */
export interface PaginatedResponse<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
  totalPaginas: number;
}

/** Payload para crear una solicitud (POST /api/solicitudes) */
export interface CrearSolicitudPayload {
  nombre: string;
  correo: string;
  asunto: string;
  mensaje: string;
  attachments?: Attachment[];
}

/** Respuesta de error de validación de la API */
export interface ApiValidationError {
  error: string;
  detalles: Array<{ campo: string; mensaje: string }>;
}
