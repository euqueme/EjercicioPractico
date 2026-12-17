import { ChangeEvent, FormEvent, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  solicitudesApi,
  MAX_ADJUNTOS,
} from '../services/solicitudes.service';
import type { CrearSolicitudPayload, Solicitud } from '../types/api';
import styles from './FormularioNuevaSolicitud.module.css';

/** Errores de validación por campo */
type ErroresCampo = Partial<Record<keyof CrearSolicitudPayload, string>>;

const CORREO_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/**
 * Valida los campos del formulario en cliente.
 * Reglas (alineadas con el backend):
 *   nombre  → obligatorio, 2-100
 *   correo  → obligatorio, formato válido
 *   asunto  → obligatorio, 3-200
 *   mensaje → obligatorio, 5-2000
 * Los destinatarios fijos (To/Cc/Bcc) se configuran en el .env del backend.
 */
export function validarSolicitud(valores: CrearSolicitudPayload): ErroresCampo {
  const errores: ErroresCampo = {};

  const nombre = valores.nombre.trim();
  if (!nombre) errores.nombre = 'El nombre es obligatorio';
  else if (nombre.length < 2) errores.nombre = 'El nombre debe tener al menos 2 caracteres';
  else if (nombre.length > 100) errores.nombre = 'El nombre no puede superar 100 caracteres';

  const correo = valores.correo.trim();
  if (!correo) errores.correo = 'El correo es obligatorio';
  else if (!CORREO_REGEX.test(correo)) errores.correo = 'Correo electrónico inválido';

  const asunto = valores.asunto.trim();
  if (!asunto) errores.asunto = 'El asunto es obligatorio';
  else if (asunto.length < 3) errores.asunto = 'El asunto debe tener al menos 3 caracteres';
  else if (asunto.length > 200) errores.asunto = 'El asunto no puede superar 200 caracteres';

  const mensaje = valores.mensaje.trim();
  if (!mensaje) errores.mensaje = 'El mensaje es obligatorio';
  else if (mensaje.length < 5) errores.mensaje = 'El mensaje debe tener al menos 5 caracteres';
  else if (mensaje.length > 2000) errores.mensaje = 'El mensaje no puede superar 2000 caracteres';

  return errores;
}

/** Valores iniciales del formulario */
const VALORES_INICIALES: CrearSolicitudPayload = {
  nombre: '',
  correo: '',
  asunto: '',
  mensaje: '',
};

export function FormularioNuevaSolicitud() {
  const navigate = useNavigate();
  const [valores, setValores] = useState(VALORES_INICIALES);
  const [errores, setErrores] = useState<ErroresCampo>({});
  const [tocado, setTocado] = useState<Partial<Record<keyof CrearSolicitudPayload, boolean>>>({});
  const [enviando, setEnviando] = useState(false);
  const [errorGlobal, setErrorGlobal] = useState<string | null>(null);
  const [creada, setCreada] = useState<Solicitud | null>(null);
  const [archivos, setArchivos] = useState<File[]>([]);
  const [errorArchivos, setErrorArchivos] = useState<string[]>([]);

  function handleChange(
    e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
  ): void {
    const { name, value } = e.target;
    const nuevo = { ...valores, [name]: value };
    setValores(nuevo);
    // Revalida en vivo si el campo ya fue tocado
    if (tocado[name as keyof CrearSolicitudPayload]) {
      const nuevosErrores = validarSolicitud(nuevo);
      setErrores((prev) => ({ ...prev, [name]: nuevosErrores[name as keyof CrearSolicitudPayload] }));
    }
  }

  function handleBlur(name: keyof CrearSolicitudPayload): void {
    setTocado((prev) => ({ ...prev, [name]: true }));
    const nuevosErrores = validarSolicitud(valores);
    setErrores((prev) => ({ ...prev, [name]: nuevosErrores[name] }));
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>): Promise<void> {
    e.preventDefault();
    setErrorGlobal(null);
    setCreada(null);

    const erroresValidacion = validarSolicitud(valores);
    const erroresDeArchivos = solicitudesApi.validarArchivos(archivos);
    setErrorArchivos(erroresDeArchivos);
    setErrores(erroresValidacion);
    setTocado({ nombre: true, correo: true, asunto: true, mensaje: true });
    if (Object.keys(erroresValidacion).length > 0 || erroresDeArchivos.length > 0) return;

    setEnviando(true);
    try {
      const attachments =
        archivos.length > 0 ? await solicitudesApi.filesToAttachments(archivos) : undefined;

      const solicitud = await solicitudesApi.crear({
        nombre: valores.nombre.trim(),
        correo: valores.correo.trim(),
        asunto: valores.asunto.trim(),
        mensaje: valores.mensaje.trim(),
        attachments,
      });
      setCreada(solicitud);

      // Redirige al detalle de la solicitud creada tras un breve instante
      // (para que el usuario vea el mensaje de éxito con el estado_correo)
      setTimeout(() => navigate(`/solicitudes/${solicitud.id}`), 900);
    } catch (err) {
      setErrorGlobal(err instanceof Error ? err.message : 'Error al crear la solicitud');
    } finally {
      setEnviando(false);
    }
  }

  if (creada) {
    return (
      <div className="card">
        <div className="alert alert-success" role="status">
          <strong>¡Solicitud creada con éxito!</strong> (ID {creada.id}) — Estado del correo:{' '}
          <strong>{creada.estado_correo}</strong>
        </div>
        <p className={styles.redirectNote}>Redirigiendo al detalle…</p>
      </div>
    );
  }

  return (
    <form className={`card ${styles.form}`} onSubmit={handleSubmit} noValidate>
      <h1 className={styles.titulo}>Nueva solicitud</h1>

      {errorGlobal && (
        <div className="alert alert-error" role="alert">
          {errorGlobal}
        </div>
      )}

      <div className={styles.campo}>
        <label htmlFor="nombre">Nombre</label>
        <input
          id="nombre"
          name="nombre"
          type="text"
          value={valores.nombre}
          onChange={handleChange}
          onBlur={() => handleBlur('nombre')}
          aria-invalid={Boolean(errores.nombre)}
          aria-describedby={errores.nombre ? 'error-nombre' : undefined}
          maxLength={120}
          placeholder="Ana Pérez"
        />
        {errores.nombre && (
          <p id="error-nombre" className={styles.error} role="alert">
            {errores.nombre}
          </p>
        )}
      </div>

      <div className={styles.campo}>
        <label htmlFor="correo">Correo</label>
        <input
          id="correo"
          name="correo"
          type="email"
          value={valores.correo}
          onChange={handleChange}
          onBlur={() => handleBlur('correo')}
          aria-invalid={Boolean(errores.correo)}
          aria-describedby={errores.correo ? 'error-correo' : undefined}
          placeholder="ana@ejemplo.com"
        />
        {errores.correo && (
          <p id="error-correo" className={styles.error} role="alert">
            {errores.correo}
          </p>
        )}
      </div>

      <div className={styles.campo}>
        <label htmlFor="asunto">Asunto</label>
        <input
          id="asunto"
          name="asunto"
          type="text"
          value={valores.asunto}
          onChange={handleChange}
          onBlur={() => handleBlur('asunto')}
          aria-invalid={Boolean(errores.asunto)}
          aria-describedby={errores.asunto ? 'error-asunto' : undefined}
          maxLength={220}
          placeholder="Consulta sobre el servicio"
        />
        {errores.asunto && (
          <p id="error-asunto" className={styles.error} role="alert">
            {errores.asunto}
          </p>
        )}
      </div>

      <div className={styles.campo}>
        <label htmlFor="mensaje">Mensaje</label>
        <textarea
          id="mensaje"
          name="mensaje"
          rows={5}
          value={valores.mensaje}
          onChange={handleChange}
          onBlur={() => handleBlur('mensaje')}
          aria-invalid={Boolean(errores.mensaje)}
          aria-describedby={errores.mensaje ? 'error-mensaje' : undefined}
          placeholder="Escribe tu mensaje…"
        />
        {errores.mensaje && (
          <p id="error-mensaje" className={styles.error} role="alert">
            {errores.mensaje}
          </p>
        )}
      </div>

      <div className={styles.campo}>
        <label htmlFor="adjuntos">
          Archivos adjuntos <span className={styles.hint}>(opcional, máx. {MAX_ADJUNTOS} × 5 MB)</span>
        </label>
        <input
          id="adjuntos"
          name="adjuntos"
          type="file"
          multiple
          onChange={(e) => {
            const seleccionados = Array.from(e.target.files ?? []);
            setArchivos(seleccionados);
            setErrorArchivos(solicitudesApi.validarArchivos(seleccionados));
          }}
          aria-invalid={errorArchivos.length > 0}
          aria-describedby={errorArchivos.length > 0 ? 'error-adjuntos' : undefined}
          accept=".pdf,.png,.jpg,.jpeg,.txt,.doc,.docx,.xls,.xlsx"
        />
        {archivos.length > 0 && (
          <ul className={styles.listaArchivos}>
            {archivos.map((f) => (
              <li key={f.name}>
                {f.name} <span className={styles.tamano}>({(f.size / 1024).toFixed(0)} KB)</span>
              </li>
            ))}
          </ul>
        )}
        {errorArchivos.length > 0 && (
          <div id="error-adjuntos" role="alert" className={styles.error}>
            {errorArchivos.map((msg) => (
              <p key={msg}>{msg}</p>
            ))}
          </div>
        )}
      </div>

      <div className={styles.acciones}>
        <button type="submit" className="btn btn-primary" disabled={enviando}>
          {enviando ? 'Enviando…' : 'Crear solicitud'}
        </button>
      </div>
    </form>
  );
}

export default FormularioNuevaSolicitud;
