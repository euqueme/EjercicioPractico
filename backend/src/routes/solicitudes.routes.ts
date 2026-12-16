import { Router } from 'express';
import { solicitudesController } from '../controllers/solicitudes.controller';

const router = Router();

// La validación con Zod ocurre dentro de SolicitudService.crearSolicitud
router.post('/', (req, res, next) => solicitudesController.crear(req, res, next));
router.get('/', (req, res, next) => solicitudesController.listar(req, res, next));
router.get('/:id', (req, res, next) => solicitudesController.obtenerDetalle(req, res, next));
router.post('/:id/reintentar', (req, res, next) =>
  solicitudesController.reintentar(req, res, next)
);

export default router;
