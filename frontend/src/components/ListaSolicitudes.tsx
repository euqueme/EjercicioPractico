import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { solicitudesApi } from '../services/solicitudes.service';
import type { Solicitud } from '../types/api';
import { EstadoBadge } from './EstadoBadge';
import { formatearFecha } from '../utils/format';
import styles from './ListaSolicitudes.module.css';

const LIMITES_DISPONIBLES = [5, 10, 20, 50];

/**
 * Lista paginada de solicitudes consumiendo GET /api/solicitudes?page=&limit=.
 * Columnas: id, nombre, correo, asunto, estado_correo (badge) y fecha.
 */
export function ListaSolicitudes() {
  const [solicitudes, setSolicitudes] = useState<Solicitud[]>([]);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [total, setTotal] = useState(0);
  const [totalPaginas, setTotalPaginas] = useState(1);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const cargar = useCallback(async (pagina: number, tamano: number) => {
    setCargando(true);
    setError(null);
    try {
      const respuesta = await solicitudesApi.listar(pagina, tamano);
      setSolicitudes(respuesta.data);
      setTotal(respuesta.total);
      setTotalPaginas(respuesta.totalPaginas);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al cargar las solicitudes');
      setSolicitudes([]);
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    void cargar(page, limit);
  }, [cargar, page, limit]);

  function cambiarPagina(nueva: number): void {
    setPage(nueva);
  }

  function cambiarLimit(nuevo: number): void {
    setLimit(nuevo);
    setPage(1);
  }

  return (
    <section className={styles.contenedor}>
      <div className={styles.cabecera}>
        <h1 className={styles.titulo}>Solicitudes</h1>
        <Link to="/nueva" className="btn btn-primary">
          + Nueva solicitud
        </Link>
      </div>

      {error && (
        <div className="alert alert-error" role="alert">
          {error}{' '}
          <button
            type="button"
            className={styles.reintentar}
            onClick={() => void cargar(page, limit)}
          >
            Reintentar
          </button>
        </div>
      )}

      {cargando ? (
        <div className="loading-state" role="status">
          Cargando solicitudes…
        </div>
      ) : solicitudes.length === 0 && !error ? (
        <div className="card" role="status">
          <p>No hay solicitudes registradas todavía.</p>
          <Link to="/nueva">Crear la primera</Link>
        </div>
      ) : (
        <>
          <div className={`card ${styles.tablaWrap}`}>
            <table className={styles.tabla}>
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Nombre</th>
                  <th>Correo</th>
                  <th>Asunto</th>
                  <th>Estado</th>
                  <th>Fecha</th>
                  <th aria-label="Acciones" />
                </tr>
              </thead>
              <tbody>
                {solicitudes.map((s) => (
                  <tr key={s.id}>
                    <td>#{s.id}</td>
                    <td>{s.nombre}</td>
                    <td>{s.correo}</td>
                    <td className={styles.asunto}>{s.asunto}</td>
                    <td>
                      <EstadoBadge estado={s.estado_correo} />
                    </td>
                    <td className={styles.fecha}>{formatearFecha(s.creado_en)}</td>
                    <td>
                      <Link to={`/solicitudes/${s.id}`} className={styles.verDetalle}>
                        Ver detalle
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className={styles.paginacion}>
            <span className={styles.resumen}>
              Página {page} de {totalPaginas} — {total} solicitudes
            </span>

            <div className={styles.controles}>
              <label className={styles.limitLabel}>
                Por página:
                <select
                  value={limit}
                  onChange={(e) => cambiarLimit(Number(e.target.value))}
                  aria-label="Elementos por página"
                >
                  {LIMITES_DISPONIBLES.map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </label>

              <button
                type="button"
                className="btn"
                onClick={() => cambiarPagina(page - 1)}
                disabled={page <= 1 || cargando}
              >
                ← Anterior
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => cambiarPagina(page + 1)}
                disabled={page >= totalPaginas || cargando}
              >
                Siguiente →
              </button>
            </div>
          </div>
        </>
      )}
    </section>
  );
}

export default ListaSolicitudes;
