import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { solicitudesApi } from '../services/solicitudes.service';
import type { SolicitudDetalle } from '../types/api';
import { EstadoBadge } from './EstadoBadge';
import { formatearFecha, formatearJSON } from '../utils/format';
import styles from './DetalleSolicitud.module.css';

type EstadoCarga = 'cargando' | 'error' | 'no-encontrada' | 'listo';

/**
 * Detalle de una solicitud: campos, adjuntos, bitácora de correos
 * y botón de reintento cuando el estado es ERROR.
 */
export function DetalleSolicitud() {
  const { id } = useParams<{ id: string }>();
  const [solicitud, setSolicitud] = useState<SolicitudDetalle | null>(null);
  const [estado, setEstado] = useState<EstadoCarga>('cargando');
  const [mensajeError, setMensajeError] = useState<string | null>(null);
  const [reintentando, setReintentando] = useState(false);
  const [mensajeReintento, setMensajeReintento] = useState<string | null>(null);
  const [errorReintento, setErrorReintento] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    const idNumerico = Number(id);
    if (!id || !Number.isInteger(idNumerico) || idNumerico <= 0) {
      setEstado('no-encontrada');
      return;
    }

    setEstado('cargando');
    setMensajeError(null);
    try {
      const detalle = await solicitudesApi.obtenerDetalle(idNumerico);
      setSolicitud(detalle);
      setEstado('listo');
    } catch (err) {
      const status = (err as Error & { status?: number }).status;
      if (status === 404) {
        setEstado('no-encontrada');
      } else {
        setMensajeError(err instanceof Error ? err.message : 'Error al cargar el detalle');
        setEstado('error');
      }
    }
  }, [id]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  /** Reintenta el envío de la solicitud (solo disponible en estado ERROR). */
  async function handleReintentar(): Promise<void> {
    if (!solicitud) return;
    setReintentando(true);
    setErrorReintento(null);
    setMensajeReintento(null);
    try {
      const actualizada = await solicitudesApi.reintentar(solicitud.id);
      setSolicitud((prev) =>
        prev ? { ...prev, estado_correo: actualizada.estado_correo } : prev
      );
      // Recarga la bitácora para mostrar el nuevo intento
      await cargar();
      setMensajeReintento(
        `Reintento ejecutado. Nuevo estado: ${actualizada.estado_correo}`
      );
    } catch (err) {
      setErrorReintento(err instanceof Error ? err.message : 'Error al reintentar el envío');
    } finally {
      setReintentando(false);
    }
  }

  return (
    <section className={styles.contenedor}>
      <div className={styles.cabecera}>
        <Link to="/" className={styles.volver}>
          ← Volver a la lista
        </Link>
      </div>

      {estado === 'cargando' && (
        <div className="loading-state" role="status">
          Cargando detalle de la solicitud…
        </div>
      )}

      {estado === 'no-encontrada' && (
        <div className="alert alert-error" role="alert">
          <strong>Solicitud no encontrada.</strong> No existe ninguna solicitud con ID {id}.
        </div>
      )}

      {estado === 'error' && (
        <div className="alert alert-error" role="alert">
          {mensajeError}{' '}
          <button type="button" className={styles.reintentar} onClick={() => void cargar()}>
            Reintentar
          </button>
        </div>
      )}

      {estado === 'listo' && solicitud && (
        <>
          <div className="card">
            <div className={styles.tituloFila}>
              <h1 className={styles.titulo}>Solicitud #{solicitud.id}</h1>
              <EstadoBadge estado={solicitud.estado_correo} />
            </div>

            <dl className={styles.datos}>
              <dt>Nombre</dt>
              <dd>{solicitud.nombre}</dd>

              <dt>Correo</dt>
              <dd>{solicitud.correo}</dd>

              <dt>Asunto</dt>
              <dd>{solicitud.asunto}</dd>

              <dt>Mensaje</dt>
              <dd className={styles.mensaje}>{solicitud.mensaje}</dd>

              <dt>Estado del correo</dt>
              <dd>
                <EstadoBadge estado={solicitud.estado_correo} />
              </dd>

              <dt>Creada el</dt>
              <dd>{formatearFecha(solicitud.creado_en)}</dd>
            </dl>

            {/* Adjuntos de la solicitud */}
            {solicitud.archivos.length > 0 && (
              <>
                <h2 className={styles.subtitulo}>
                  Archivos adjuntos{' '}
                  <span className={styles.conteo}>({solicitud.archivos.length})</span>
                </h2>
                <ul className={styles.archivos}>
                  {solicitud.archivos.map((a) => (
                    <li key={a.id}>
                      <span className={styles.nombreArchivo}>{a.filename}</span>{' '}
                      <span className={styles.tipoArchivo}>{a.content_type}</span>
                    </li>
                  ))}
                </ul>
              </>
            )}

            {/* Reintento de envío: solo para solicitudes en ERROR */}
            {solicitud.estado_correo === 'ERROR' && (
              <div className={styles.zonaReintento}>
                {mensajeReintento && (
                  <div className="alert alert-success" role="status">
                    {mensajeReintento}
                  </div>
                )}
                {errorReintento && (
                  <div className="alert alert-error" role="alert">
                    {errorReintento}
                  </div>
                )}
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => void handleReintentar()}
                  disabled={reintentando}
                >
                  {reintentando ? 'Reintentando…' : '↻ Reintentar envío'}
                </button>
              </div>
            )}
          </div>

          <div className="card">
            <h2 className={styles.subtitulo}>
              Bitácora de correos{' '}
              <span className={styles.conteo}>({solicitud.bitacora.length})</span>
            </h2>

            {solicitud.bitacora.length === 0 ? (
              <p className={styles.vacia}>No hay intentos de envío registrados.</p>
            ) : (
              <ul className={styles.bitacora}>
                {solicitud.bitacora.map((b) => (
                  <li key={b.id} className={styles.entrada}>
                    <div className={styles.entradaCabecera}>
                      <span className={styles.codigoHttp}>
                        HTTP {b.codigo_http ?? '—'}
                      </span>
                      <span className={styles.fecha}>{formatearFecha(b.fecha_envio)}</span>
                    </div>
                    <pre className={styles.json}>{formatearJSON(b.respuesta_api)}</pre>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}
    </section>
  );
}

export default DetalleSolicitud;
