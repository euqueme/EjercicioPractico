import { Router } from 'express';
import { pool } from '../config/database';

const router = Router();

/**
 * GET /api/health
 * Healthcheck del backend: verifica que el proceso esté vivo
 * y que la base de datos responda (SELECT 1).
 */
router.get('/health', async (_req, res) => {
  const inicio = Date.now();
  try {
    await pool.query('SELECT 1');
    res.status(200).json({
      status: 'ok',
      database: 'up',
      latency_ms: Date.now() - inicio,
      uptime_s: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    res.status(503).json({
      status: 'degraded',
      database: 'down',
      error: error instanceof Error ? error.message : 'Error desconocido',
      timestamp: new Date().toISOString(),
    });
  }
});

export default router;
