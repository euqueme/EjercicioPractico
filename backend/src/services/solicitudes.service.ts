import { z } from 'zod';
import { SolicitudRepository, Solicitud, EstadoCorreo } from '../repositories/solicitudes.repository';
import { BitacoraRepository, BitacoraCorreo } from '../repositories/bitacora.repository';
import { correosService, ResultadoEnvio } from './correos.service';
import { ValidationError, NotFoundError, ConflictError } from '../errors/domain.errors';

// =====================================================
// Esquema de validación (Zod)
// =====================================================
export const crearSolicitudSchema = z.object({
  nombre: z
    .string({ required_error: 'El nombre es obligatorio' })
    .trim()
    .min(2, 'El nombre debe tener al menos 2 caracteres')
    .max(100, 'El nombre no puede superar 100 caracteres'),
  correo: z
    .string({ required_error: 'El correo es obligatorio' })
    .trim()
    .email('Correo electrónico inválido')
    .max(150, 'El correo no puede superar 150 caracteres'),
  asunto: z
    .string({ required_error: 'El asunto es obligatorio' })
    .trim()
    .min(3, 'El asunto debe tener al menos 3 caracteres')
    .max(200, 'El asunto no puede superar 200 caracteres'),
  mensaje: z
    .string({ required_error: 'El mensaje es obligatorio' })
    .trim()
    .min(5, 'El mensaje debe tener al menos 5 caracteres')
    .max(2000, 'El mensaje no puede superar 2000 caracteres'),
});

export type CrearSolicitudInput = z.infer<typeof crearSolicitudSchema>;

/** Detalle de una solicitud: solicitud + su bitácora de envíos */
export interface SolicitudDetalle extends Solicitud {
  bitacora: BitacoraCorreo[];
}

// =====================================================
// Orquestación
// =====================================================

/**
 * Registra el resultado del intento de envío:
 *   1. actualiza estado_correo (ENVIADO / ERROR)
 *   2. inserta SIEMPRE el registro en la bitácora (éxito o fallo)
 * Lo hace en una transacción lógica (repositorios encadenados).
 * Si la bitácora fallara, no se pierde el resultado del estado.
 */
async function persistirResultadoEnvio(
  solicitudId: number,
  resultado: ResultadoEnvio
): Promise<Solicitud | null> {
  const estadoFinal: EstadoCorreo = resultado.ok ? 'ENVIADO' : 'ERROR';

  const actualizada = await SolicitudRepository.actualizarEstadoCorreo(solicitudId, estadoFinal);

  // SIEMPRE se registra en bitácora, tanto en éxito como en fallo
  await BitacoraRepository.registrar({
    solicitudId,
    respuestaApi: resultado.respuesta,
    codigoHttp: resultado.codigoHttp,
  });

  return actualizada;
}

export const SolicitudService = {
  /**
   * Crea una solicitud, intenta enviar el correo de confirmación y
   * devuelve la solicitud con su estado final (ENVIADO o ERROR).
   *
   * - Valida con Zod (ValidationError con detalle si falla).
   * - Inserta la solicitud como PENDIENTE antes de enviar.
   * - El envío de correo NUNCA lanza: si falla, la solicitud se conserva con ERROR.
   * - La respuesta del envío se registra SIEMPRE en bitacora_correos.
   */
  async crearSolicitud(datos: CrearSolicitudInput): Promise<Solicitud> {
    // 1. Validación
    const parsed = crearSolicitudSchema.safeParse(datos);
    if (!parsed.success) {
      throw new ValidationError(
        'Datos de la solicitud inválidos',
        parsed.error.issues.map((i) => ({
          campo: i.path.join('.') || 'body',
          mensaje: i.message,
        }))
      );
    }
    const valido = parsed.data;

    // 2. Insertar como PENDIENTE (estado por defecto de la tabla)
    const solicitud = await SolicitudRepository.crear(valido);

    // 3. Enviar correo (enviarConfirmacion) — nunca lanza, devuelve ResultadoEnvio
    const resultado = await correosService.enviarSolicitud({
      id: solicitud.id,
      nombre: solicitud.nombre,
      correo: solicitud.correo,
      asunto: solicitud.asunto,
      mensaje: solicitud.mensaje,
    });

    // 4. Actualizar estado + registrar bitácora SIEMPRE
    const actualizada = await persistirResultadoEnvio(solicitud.id, resultado);

    // 5. Devolver solicitud con estado final
    return actualizada ?? { ...solicitud, estado_correo: resultado.ok ? 'ENVIADO' : 'ERROR' };
  },

  /**
   * Listado paginado, orden descendente por fecha de creación.
   * Forma HTTP: { data, total, page, limit, totalPaginas }
   */
  async listarSolicitudes(page = 1, limit = 10) {
    const pagina = await SolicitudRepository.listar(page, limit);
    return {
      data: pagina.items,
      total: pagina.total,
      page: pagina.page,
      limit: pagina.limit,
      totalPaginas: pagina.totalPaginas,
    };
  },

  /**
   * Solicitud + bitácora de correos.
   * Lanza NotFoundError si el id no existe.
   */
  async obtenerDetalle(id: number): Promise<SolicitudDetalle> {
    const solicitud = await SolicitudRepository.obtenerPorId(id);
    if (!solicitud) {
      throw new NotFoundError(`Solicitud ${id} no encontrada`);
    }
    const bitacora = await BitacoraRepository.obtenerPorSolicitudId(id);
    return { ...solicitud, bitacora };
  },

  /**
   * Reintenta el envío de una solicitud que quedó en ERROR.
   * - NotFoundError si no existe.
   * - ConflictError si su estado no es ERROR.
   * Actualiza estado y registra la nueva respuesta en bitácora.
   */
  async reintentarEnvio(id: number): Promise<Solicitud> {
    const solicitud = await SolicitudRepository.obtenerPorId(id);
    if (!solicitud) {
      throw new NotFoundError(`Solicitud ${id} no encontrada`);
    }
    if (solicitud.estado_correo !== 'ERROR') {
      throw new ConflictError(
        `Solo se pueden reintentar solicitudes en estado ERROR (actual: ${solicitud.estado_correo})`
      );
    }

    const resultado = await correosService.reintentar({
      id: solicitud.id,
      nombre: solicitud.nombre,
      correo: solicitud.correo,
      asunto: solicitud.asunto,
      mensaje: solicitud.mensaje,
    });

    const actualizada = await persistirResultadoEnvio(solicitud.id, resultado);
    return actualizada ?? { ...solicitud, estado_correo: resultado.ok ? 'ENVIADO' : 'ERROR' };
  },
};

export default SolicitudService;
