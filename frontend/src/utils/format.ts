/** Utilidades de formato para el frontend */

/** Formatea una fecha ISO a formato local legible: 16/12/2026 22:30 */
export function formatearFecha(iso: string | null | undefined): string {
  if (!iso) return '—';
  const fecha = new Date(iso);
  if (Number.isNaN(fecha.getTime())) return '—';
  return fecha.toLocaleString('es-ES', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** Serializa un valor JSON unknown a texto legible (pretty) */
export function formatearJSON(valor: unknown): string {
  if (valor === null || valor === undefined) return '—';
  try {
    return JSON.stringify(valor, null, 2);
  } catch {
    return String(valor);
  }
}
