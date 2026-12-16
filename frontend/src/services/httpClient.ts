import axios, { AxiosError, AxiosInstance } from 'axios';

/**
 * Cliente HTTP centralizado del frontend.
 * baseURL se toma de import.meta.env.VITE_API_URL (inyectada por Vite en build/dev).
 */
const baseURL = (import.meta.env.VITE_API_URL ?? 'http://localhost:3000').replace(/\/+$/, '');

export const httpClient: AxiosInstance = axios.create({
  baseURL: `${baseURL}/api`,
  timeout: 15_000,
  headers: {
    'Content-Type': 'application/json',
  },
});

/** Interceptor de respuesta: normaliza errores de red/HTTP a un Error legible */
httpClient.interceptors.response.use(
  (response) => response,
  (error: AxiosError) => {
    if (!error.response) {
      return Promise.reject(new Error('No se pudo conectar con el servidor'));
    }

    const data = error.response.data as { error?: string } | undefined;
    const mensaje = data?.error ?? `Error HTTP ${error.response.status}`;
    const apiError = new Error(mensaje) as Error & { status?: number; detalles?: unknown };
    apiError.status = error.response.status;
    apiError.detalles = (data as { detalles?: unknown })?.detalles;
    return Promise.reject(apiError);
  }
);

export default httpClient;
