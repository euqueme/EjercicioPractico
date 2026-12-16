import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { solicitudesApi } from '../services/solicitudes.service';
import type { SolicitudDetalle } from '../types/api';
import { EstadoBadge } from './EstadoBadge';
import { formatearFecha, formatearJSON } from '../utils/format';
import styles from './DetalleSolicitud.module.css';

type EstadoCarga = 'cargando' | 'error' | 'no-encontrada' | 'listo';

/**
 * Detalle de una solicitud: todos sus campos + bitácora de correos.
 * Consume GET /api/solicitudes/:id. Maneja 404 con mensaje claro.
 */
export function DetalleSolicitud() {
  const { id } = useParams<{ id: string }>();
  const [solicitud, setSolicitud] = useState<SolicitudDetalle | null>(null);
  const [estado, setEstado] = useState<EstadoCarga>('cargando');
  const [mensajeError, setMensajeError] = useState<string | null>(null);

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
