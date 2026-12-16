import { Link } from 'react-router-dom';

/**
 * Ruta comodín `*` — página 404 del frontend.
 */
export function NotFoundPage() {
  return (
    <div className="card">
      <h1>404 — Página no encontrada</h1>
      <p>La ruta solicitada no existe.</p>
      <Link to="/">Volver a la lista de solicitudes</Link>
    </div>
  );
}

export default NotFoundPage;
