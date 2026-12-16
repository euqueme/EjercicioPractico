import { Router } from 'express';
import { solicitudesController } from '../controllers/solicitudes.controller';

const router = Router();

// La validación con Zod ocurre dentro de SolicitudService.crearSolicitud
router.post('/', solicitudesController.crear.bind(solicitudesController));
router.get('/', solicitudesController.listar.bind(solicitudesController));
router.get('/:id', solicitudesController.obtenerDetalle.bind(solicitudesController));
router.post('/:id/reintentar', solicitudesController.reintentar.bind(solicitudesController));

export default router;
