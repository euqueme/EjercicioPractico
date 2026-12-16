import { solicitudesRepository, NuevaSolicitud, Solicitud } from '../repositories/solicitudes.repository';

/** Reglas de negocio para solicitudes */
export const solicitudesService = {
  async crear(data: NuevaSolicitud): Promise<Solicitud> {
    // Normalización básica antes de persistir
    const solicitud = await solicitudesRepository.crear({
      ...data,
      nombre: data.nombre.trim(),
      correo: data.correo.trim().toLowerCase(),
      asunto: data.asunto.trim(),
    });
    return solicitud;
  },

  async listar(): Promise<Solicitud[]> {
    return solicitudesRepository.listar();
  },

  async obtenerPorId(id: number): Promise<Solicitud | null> {
    return solicitudesRepository.buscarPorId(id);
  },

  async eliminar(id: number): Promise<boolean> {
    return solicitudesRepository.eliminar(id);
  },
};
