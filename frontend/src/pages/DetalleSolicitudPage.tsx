import { useParams } from 'react-router-dom';

/**
 * Ruta `/solicitudes/:id` — Detalle de una solicitud (solicitud + bitácora).
 * Placeholder de infraestructura: el componente visual se implementa después.
 */
export function DetalleSolicitudPage() {
  const { id } = useParams<{ id: string }>();
  return (
    <section>
      <h1>Detalle de la solicitud #{id}</h1>
      <p>Placeholder — aquí irá el detalle y la bitácora de correos.</p>
    </section>
  );
}

export default DetalleSolicitudPage;
