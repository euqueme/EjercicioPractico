import httpClient from './httpClient';
import type {
  Solicitud,
  SolicitudDetalle,
  PaginatedResponse,
  CrearSolicitudPayload,
} from '../types/api';

/** Máximo por archivo (binario), alineado con el backend (5 MB) */
export const MAX_TAMANO_ARCHIVO = 5 * 1024 * 1024;
/** Máximo de archivos por solicitud */
export const MAX_ADJUNTOS = 5;
/** Tipos MIME permitidos (debe coincidir con el backend) */
export const TIPOS_PERMITIDOS = [
  'application/pdf',
  'image/png',
  'image/jpeg',
  'text/plain',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
] as const;

/**
 * Lee un File y lo convierte a base64 (sin prefijo data:).
 */
export function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const resultado = String(reader.result);
      const base64 = resultado.includes(',') ? resultado.split(',')[1] : resultado;
      resolve(base64);
    };
    reader.onerror = () => reject(new Error(`No se pudo leer ${file.name}`));
    reader.readAsDataURL(file);
  });
}

/**
 * Llamadas tipadas a los endpoints de solicitudes del backend.
 */
export const solicitudesApi = {
  /** GET /api/solicitudes?page=&limit= → { data, total, page, limit, totalPaginas } */
  async listar(page = 1, limit = 10): Promise<PaginatedResponse<Solicitud>> {
    const { data } = await httpClient.get<PaginatedResponse<Solicitud>>('/solicitudes', {
      params: { page, limit },
    });
    return data;
  },

  /** GET /api/solicitudes/:id → solicitud + bitácora */
  async obtenerDetalle(id: number): Promise<SolicitudDetalle> {
    const { data } = await httpClient.get<SolicitudDetalle>(`/solicitudes/${id}`);
    return data;
  },

  /** POST /api/solicitudes → solicitud creada con estado final */
  async crear(payload: CrearSolicitudPayload): Promise<Solicitud> {
    const { data } = await httpClient.post<Solicitud>('/solicitudes', payload);
    return data;
  },

  /** POST /api/solicitudes/:id/reintentar → reintento de envío */
  async reintentar(id: number): Promise<Solicitud> {
    const { data } = await httpClient.post<Solicitud>(`/solicitudes/${id}/reintentar`);
    return data;
  },

  /**
   * Valida archivos seleccionados (cliente): tamaño, tipo y cantidad.
   * Devuelve mensajes de error por archivo inválido.
   */
  validarArchivos(files: File[]): string[] {
    const errores: string[] = [];
    if (files.length > MAX_ADJUNTOS) {
      errores.push(`Máximo ${MAX_ADJUNTOS} archivos por solicitud`);
    }
    for (const file of files) {
      if (file.size > MAX_TAMANO_ARCHIVO) {
        errores.push(`${file.name} supera el máximo de 5 MB`);
      }
      if (!TIPOS_PERMITIDOS.includes(file.type as (typeof TIPOS_PERMITIDOS)[number])) {
        errores.push(`${file.name}: tipo de archivo no permitido (${file.type || 'desconocido'})`);
      }
    }
    return errores;
  },

  /** Convierte File[] al formato attachments del contrato B&B */
  async filesToAttachments(files: File[]) {
    return Promise.all(
      files.map(async (file) => ({
        filename: file.name,
        contentType: file.type,
        contentBase64: await fileToBase64(file),
      }))
    );
  },
};

export default solicitudesApi;
