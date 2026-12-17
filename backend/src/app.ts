import express, { Application } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { requestLogger } from './middlewares/request-logger.middleware';
import { errorHandler } from './middlewares/error.middleware';
import healthRoutes from './routes/health.routes';
import solicitudesRoutes from './routes/solicitudes.routes';

/**
 * Construye la aplicación Express sin levantarla.
 * Separado de index.ts para poder testarla con supertest.
 */
export function createApp(): Application {
  const app = express();

  /* ---------- Seguridad y parsing ---------- */
  app.use(helmet());
  app.use(
    cors({
      origin: process.env.CORS_ORIGIN?.split(',').map((o) => o.trim()) || true,
      credentials: true,
    })
  );
  // Los adjuntos viajan en base64 dentro del JSON: 5 MB binarios ≈ 6.7 MB base64 por archivo.
  app.use(express.json({ limit: '36mb' }));

  /* ---------- Log de peticiones ---------- */
  app.use(requestLogger);

  /* ---------- Rutas montadas en /api ---------- */
  app.use('/api/health', healthRoutes);
  app.use('/api/solicitudes', solicitudesRoutes);

  /* ---------- 404 para rutas no encontradas ---------- */
  app.use((req, res) => {
    res.status(404).json({
      error: `Ruta no encontrada: ${req.method} ${req.originalUrl}`,
    });
  });

  /* ---------- Manejo centralizado de errores (siempre último) ---------- */
  app.use(errorHandler);

  return app;
}

export default createApp;
