import axios from 'axios';

/** Resultado del intento de envío de correo */
export interface ResultadoEnvio {
  exito: boolean;
  codigoHttp: number | null;
  respuestaApi: Record<string, unknown> | null;
}

/**
 * Servicio de integración con la API externa de correos.
 * Lee API_CORREOS_URL y API_CORREOS_KEY del entorno.
 */
export const correosService = {
  async enviar(solicitud: {
    id: number;
    correo: string;
    asunto: string;
    mensaje: string;
  }): Promise<ResultadoEnvio> {
    const url = process.env.API_CORREOS_URL;
    const apiKey = process.env.API_CORREOS_KEY;

    if (!url || !apiKey) {
      console.warn('[correos] API_CORREOS_URL o API_CORREOS_KEY no configuradas');
      return {
        exito: false,
        codigoHttp: null,
        respuestaApi: { error: 'API de correos no configurada' },
      };
    }

    try {
      const response = await axios.post(
        url,
        {
          destinatario: solicitud.correo,
          asunto: solicitud.asunto,
          mensaje: solicitud.mensaje,
        },
        {
          headers: { Authorization: `Bearer ${apiKey}` },
          timeout: 10_000,
        }
      );
      return {
        exito: response.status >= 200 && response.status < 300,
        codigoHttp: response.status,
        respuestaApi: response.data as Record<string, unknown>,
      };
    } catch (error) {
      if (axios.isAxiosError(error)) {
        return {
          exito: false,
          codigoHttp: error.response?.status ?? null,
          respuestaApi:
            (error.response?.data as Record<string, unknown>) ?? { error: error.message },
        };
      }
      return { exito: false, codigoHttp: null, respuestaApi: { error: 'Error desconocido' } };
    }
  },
};
