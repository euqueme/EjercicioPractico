import dotenv from 'dotenv';
import path from 'path';
import { createApp } from './app';
import { pool } from './config/database';

// Carga .env local y, si no existe, el de la raíz del proyecto
dotenv.config({ path: path.resolve(process.cwd(), '.env') });
dotenv.config({ path: path.resolve(process.cwd(), '../.env') });

const PORT = parseInt(process.env.PORT || '3000', 10);

/* ---------- Aplicación ---------- */
const app = createApp();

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
