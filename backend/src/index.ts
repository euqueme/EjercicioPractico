import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import dotenv from 'dotenv';
import path from 'path';
import { errorHandler } from './middlewares/error.middleware';
import healthRoutes from './routes/health.routes';
import solicitudesRoutes from './routes/solicitudes.routes';
import correosRoutes from './routes/correos.routes';
import { pool } from './config/database';

// Busca el .env en backend/ y también en la raíz del proyecto (dev local)
dotenv.config({ path: path.resolve(process.cwd(), '.env') });
dotenv.config({ path: path.resolve(process.cwd(), '../.env') });

const app = express();
const PORT = parseInt(process.env.PORT || '3000', 10);

/* ---------- Middleware global ---------- */
app.use(helmet());
app.use(cors());
app.use(express.json({ limit: '1mb' }));

/* ---------- Rutas ---------- */
app.use('/api', healthRoutes);
app.use('/api/solicitudes', solicitudesRoutes);
app.use('/api/correos', correosRoutes);

/* ---------- 404 ---------- */
app.use((_req, res) => {
  res.status(404).json({ error: 'Ruta no encontrada' });
});

/* ---------- Manejo de errores (siempre último) ---------- */
app.use(errorHandler);

/* ---------- Arranque ---------- */
const server = app.listen(PORT, () => {
  console.log(`[backend] Servidor escuchando en puerto ${PORT}`);
});

/* ---------- Cierre ordenado ---------- */
async function shutdown(signal: string) {
  console.log(`\n[backend] ${signal} recibido, cerrando...`);
  server.close(async () => {
    await pool.end();
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

export default app;
