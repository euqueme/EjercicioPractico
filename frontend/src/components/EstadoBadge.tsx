import type { EstadoCorreo } from '../types/api';
import styles from './EstadoBadge.module.css';

interface Props {
  estado: EstadoCorreo;
}

/**
 * Badge de color del estado del correo:
 *   ENVIADO   → verde
 *   PENDIENTE → amarillo
 *   ERROR     → rojo
 */
export function EstadoBadge({ estado }: Props) {
  const clase =
    estado === 'ENVIADO'
      ? styles.enviado
      : estado === 'PENDIENTE'
        ? styles.pendiente
        : styles.error;

  return <span className={`${styles.badge} ${clase}`}>{estado}</span>;
}

export default EstadoBadge;
