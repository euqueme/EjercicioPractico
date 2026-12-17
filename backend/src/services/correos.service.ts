import axios, { AxiosError } from 'axios';

/**
 * Servicio de integración con la API de correos de B&B.
 *
 * Contrato:
 *   POST {API_CORREOS_URL}/api/emails/send
 *   Authorization: Bearer {API_CORREOS_KEY}
 *   Body: { to[], cc[], bcc[], subject, body, priority, attachments[], templateData{...} }
 *
 * Nunca lanza excepciones no controladas: siempre devuelve
 * `{ ok, codigoHttp, respuesta }`.
 */

// ---------- Tipos del contrato ----------
export interface Attachment {
  filename?: string;
  content?: string;
  contentType?: string;
}

export interface TemplateData {
  [clave: string]: string | number | boolean | undefined;
}

export interface EnviarCorreoPayload {
  to: string[];
  cc?: string[];
  bcc?: string[];
  subject: string;
  body: string;
  priority?: 'normal' | 'low' | 'high';
  attachments?: Attachment[];
  templateData?: TemplateData;
}

/** Resultado normalizado de cualquier intento de envío */
export interface ResultadoEnvio {
  ok: boolean;
  codigoHttp: number | null;
  respuesta: Record<string, unknown> | null;
  /** Mensaje de error legible (solo cuando ok=false) */
  error?: string;
}

/** Datos de la solicitud tal como los guarda el backend */
export interface SolicitudParaEnvio {
  id: number;
  nombre?: string;
  correo: string;
  asunto: string;
  mensaje: string;
  /** Adjuntos opcionales ya validados por el servicio de solicitudes */
  attachments?: Attachment[];
}

// ---------- Configuración ----------
const TIMEOUT_MS = 10_000;
const DEFAULT_TEMPLATE_DATA: TemplateData = { companyName: 'BYB', headerTitle: 'Titulo' };

/**
 * Modo de operación del servicio de correos:
 *   - 'real' (default): llama a la API externa configurada.
 *   - 'mock': simula una respuesta exitosa sin salir de la máquina.
 *
 * Se controla con la variable API_CORREOS_MODE ('mock' | 'real').
 */
function esModoMock(): boolean {
  return (process.env.API_CORREOS_MODE ?? '').trim().toLowerCase() === 'mock';
}

/**
 * Respuesta simulada (mock) con la misma forma que devuelve la API B&B.
 */
function respuestaMock(payload: EnviarCorreoPayload): ResultadoEnvio {
  return {
    ok: true,
    codigoHttp: 200,
    respuesta: {
      messageId: `mock-${Date.now()}`,
      status: 'accepted',
      mock: true,
      destinatario: payload.to.join(', '),
      asunto: payload.subject,
    },
  };
}

/**
 * Lee URL y API key del entorno en cada llamada.
 * Se lee dinámicamente (no en un const de módulo) para que los tests
 * que hacen process.env.XXX = ... y las pruebas con dotenv funcionen sin problemas.
 */
function getConfig(): { url: string; apiKey: string } {
  const url = (process.env.API_CORREOS_URL ?? '').replace(/\/+$/, ''); // sin slash final
  const apiKey = process.env.API_CORREOS_KEY ?? '';
  return { url, apiKey };
}

/**
 * Destinatarios fijos de la operación, configurados por .env (no por solicitud):
 *   CORREOS_TO   → destinatarios adicionales del campo To (separados por coma)
 *   CORREOS_CC   → copias
 *   CORREOS_BCC  → copias ocultas
 */
function leerListaEnv(nombre: string): string[] {
  return (process.env[nombre] ?? '')
    .split(/[,;\n]/)
    .map((c) => c.trim().toLowerCase())
    .filter(Boolean);
}

export function obtenerDestinatariosConfig(): { to: string[]; cc: string[]; bcc: string[] } {
  return {
    to: leerListaEnv('CORREOS_TO'),
    cc: leerListaEnv('CORREOS_CC'),
    bcc: leerListaEnv('CORREOS_BCC'),
  };
}

/** Construye el payload del contrato B&B a partir de una solicitud */
export function construirPayload(solicitud: SolicitudParaEnvio): EnviarCorreoPayload {
  const config = obtenerDestinatariosConfig();
  // "to" = correo del solicitante + destinatarios fijos del .env (sin duplicados)
  const to = Array.from(new Set([solicitud.correo, ...config.to]));
  return {
    to,
    cc: config.cc,
    bcc: config.bcc,
    subject: solicitud.asunto,
    body: solicitud.mensaje,
    priority: 'normal',
    attachments: solicitud.attachments ?? [],
    templateData: {
      ...DEFAULT_TEMPLATE_DATA,
      headerTitle: solicitud.asunto,
    },
  };
}

/**
 * Construye la respuesta de error normalizada.
 */
function construirError(codigoHttp: number | null, error: string): ResultadoEnvio {
  return { ok: false, codigoHttp, respuesta: { error }, error };
}

/** Indica si un error es de red/timeout (sin respuesta HTTP) */
function esErrorDeRed(error: AxiosError): boolean {
  if (!error.response) return true;
  return error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT';
}

/** Texto legible para errores de axios */
function describirError(error: AxiosError): string {
  if (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT') {
    return 'Tiempo de espera agotado al contactar la API de correos';
  }
  if (!error.response) {
    return `Error de red: ${error.message}`;
  }
  return `La API de correos respondió con HTTP ${error.response.status}`;
}

// ---------- Servicio ----------
export const correosService = {
  /**
   * Envía el correo a la API de B&B.
   * No lanza excepciones: devuelve { ok, codigoHttp, respuesta }.
   */
  async enviar(payload: EnviarCorreoPayload): Promise<ResultadoEnvio> {
    // Modo mock: responder exitoso sin llamar a la API externa
    if (esModoMock()) {
      console.warn('[correos] API_CORREOS_MODE=mock: simulando envío exitoso');
      return respuestaMock(payload);
    }

    const { url, apiKey } = getConfig();

    if (!url || !apiKey) {
      const mensaje = 'API de correos no configurada (API_CORREOS_URL / API_CORREOS_KEY)';
      console.warn(`[correos] ${mensaje}`);
      return construirError(null, mensaje);
    }

    const endpoint = `${url}/api/emails/send`;

    try {
      const response = await axios.post(endpoint, payload, {
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        timeout: TIMEOUT_MS,
      });

      return {
        ok: response.status >= 200 && response.status < 300,
        codigoHttp: response.status,
        respuesta:
          typeof response.data === 'object' && response.data !== null
            ? (response.data as Record<string, unknown>)
            : { data: response.data },
      };
    } catch (error) {
      // Manejo controlado de errores HTTP, timeout y red (nunca re-lanza)
      if (axios.isAxiosError(error)) {
        const codigoHttp = esErrorDeRed(error) ? null : (error.response?.status ?? null);
        const respuestaApi =
          error.response?.data && typeof error.response.data === 'object'
            ? (error.response.data as Record<string, unknown>)
            : null;
        const mensaje = describirError(error);

        console.error(
          `[correos] Error enviando correo${codigoHttp ? ` (HTTP ${codigoHttp})` : ''}: ${mensaje}`
        );

        return {
          ok: false,
          codigoHttp,
          respuesta: respuestaApi ?? { error: mensaje },
          error: mensaje,
        };
      }

      // Error inesperado no relacionado con axios (ej. bug de programación)
      console.error('[correos] Error inesperado:', error);
      return construirError(null, 'Error inesperado al enviar el correo');
    }
  },

  /**
   * Envía el correo generado a partir de una solicitud del backend.
   * Atajo sobre `enviar` que arma el payload del contrato.
   */
  async enviarSolicitud(solicitud: SolicitudParaEnvio): Promise<ResultadoEnvio> {
    return this.enviar(construirPayload(solicitud));
  },

  /**
   * Reintenta el envío de una solicitud.
   * - `intentos`: número total de intentos (default 3).
   * - `esperaMs`: espera entre intentos (backoff lineal, default 1000ms).
   * Devuelve el resultado del último intento (o del primero que tenga éxito).
   * Nunca lanza: si todos fallan, devuelve el último ResultadoEnvio con ok=false.
   */
  async reintentar(
    solicitud: SolicitudParaEnvio,
    intentos = 3,
    esperaMs = 1000
  ): Promise<ResultadoEnvio> {
    const totalIntentos = Math.max(1, intentos);
    let ultimoResultado: ResultadoEnvio = construirError(null, 'Sin intentos ejecutados');

    for (let intento = 1; intento <= totalIntentos; intento++) {
      ultimoResultado = await this.enviarSolicitud(solicitud);
      if (ultimoResultado.ok) return ultimoResultado;

      if (intento < totalIntentos) {
        console.warn(
          `[correos] Intento ${intento}/${totalIntentos} fallido (solicitud ${solicitud.id}); reintentando en ${esperaMs}ms`
        );
        await esperar(esperaMs);
      }
    }

    console.error(
      `[correos] Todos los ${totalIntentos} intentos fallaron para la solicitud ${solicitud.id}`
    );
    return ultimoResultado;
  },
};

function esperar(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export default correosService;
