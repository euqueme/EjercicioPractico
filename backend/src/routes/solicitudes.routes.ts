import { Router } from 'express';
import { solicitudesController } from '../controllers/solicitudes.controller';
import { validate } from '../middlewares/validate.middleware';
import { crearSolicitudSchema } from '../controllers/solicitudes.controller';

const router = Router();

router.post(
  '/',
  validate(crearSolicitudSchema),
  solicitudesController.crear.bind(solicitudesController)
);
router.get('/', solicitudesController.listar.bind(solicitudesController));
router.get('/:id', solicitudesController.obtenerPorId.bind(solicitudesController));
router.get('/:id/bitacora', solicitudesController.bitacora.bind(solicitudesController));
router.delete('/:id', solicitudesController.eliminar.bind(solicitudesController));

export default router;
