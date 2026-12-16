import { SolicitudRepository, EstadoCorreo } from '../repositories/solicitudes.repository';
import { BitacoraRepository, RegistroEnvio } from '../repositories/bitacora.repository';
import { withTransaction } from '../repositories/solicitudes.repository';
import { mapearErrorDB } from '../repositories/db-errors';

/**
 * Ejemplo de uso de TRANSACCIÓN entre ambos repositorios:
 * al registrar el resultado de un envío de correo, la actualización del
 * estado de la solicitud y el asiento en la bitácora deben ocurrir
 * ambos o ninguno (atomicidad).
 *
 * Ambos repositorios aceptan un `client` opcional: cuando se lo pasamos,
 * sus consultas corren dentro de la transacción del cliente.
 */
export async function registrarResultadoEnvio(entry: RegistroEnvio): Promise<void> {
  try {
    await withTransaction(async (tx) => {
      // 1. Actualizar estado de la solicitud (dentro de la transacción)
      const estado: EstadoCorreo = entry.estadoResultado ?? 'ERROR';
      const actualizada = await SolicitudRepository.actualizarEstadoCorreo(
        entry.solicitudId,
        estado,
        tx
      );
      if (!actualizada) {
        // Forzamos ROLLBACK: no tiene sentido bitácora sin solicitud
        throw new Error(`Solicitud ${entry.solicitudId} no existe`);
      }

      // 2. Registrar en bitácora (misma transacción, mismo client)
      await BitacoraRepository.registrar(entry, tx);

      // Al salir sin error → COMMIT automático (ambos cambios persisten)
      // Si cualquier paso lanza → ROLLBACK automático (ninguno persiste)
    });
  } catch (error) {
    throw mapearErrorDB(error, 'Error al registrar el resultado del envío');
  }
}
