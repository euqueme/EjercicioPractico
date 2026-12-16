import httpClient from './httpClient';
import type {
  Solicitud,
  SolicitudDetalle,
  PaginatedResponse,
  CrearSolicitudPayload,
} from '../types/api';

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
};

export default solicitudesApi;
