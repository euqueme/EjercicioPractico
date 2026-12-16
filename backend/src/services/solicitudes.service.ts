import { SolicitudRepository, NuevaSolicitud, Solicitud } from '../repositories/solicitudes.repository';

/** Reglas de negocio para solicitudes */
export const solicitudesService = {
  async crear(data: NuevaSolicitud): Promise<Solicitud> {
    // Normalización básica antes de persistir
    return SolicitudRepository.crear({
      ...data,
      nombre: data.nombre.trim(),
      correo: data.correo.trim().toLowerCase(),
      asunto: data.asunto.trim(),
    });
  },

  async listar(page = 1, limit = 10) {
    return SolicitudRepository.listar(page, limit);
  },

  async obtenerPorId(id: number): Promise<Solicitud | null> {
    return SolicitudRepository.obtenerPorId(id);
  },

  async eliminar(id: number): Promise<boolean> {
    return SolicitudRepository.eliminar(id);
  },
};
