import { NextFunction, Request, Response } from 'express';
import { pool } from '../config/database';

export const HealthController = {
  /**
   * GET /api/health
   * Ejecuta SELECT 1 contra la BD.
   * - 200 { status: 'ok', db: 'connected' }  → proceso vivo y BD responde
   * - 503 { status: 'error', db: 'disconnected' } → BD caída
   */
  async check(_req: Request, res: Response, _next: NextFunction): Promise<void> {
    const inicio = Date.now();
    try {
      await pool.query('SELECT 1');
      res.status(200).json({
        status: 'ok',
        db: 'connected',
        latencyMs: Date.now() - inicio,
        timestamp: new Date().toISOString(),
      });
    } catch {
      res.status(503).json({
        status: 'error',
        db: 'disconnected',
        timestamp: new Date().toISOString(),
      });
    }
  },
};
