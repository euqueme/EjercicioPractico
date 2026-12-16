import { Router } from 'express';
import { correosController } from '../controllers/correos.controller';
import { validate } from '../middlewares/validate.middleware';
import { z } from 'zod';

const router = Router();

const correoSchema = z.object({
  nombre: z.string().min(1).max(100),
  correo: z.string().email().max(150),
  asunto: z.string().min(1).max(200),
  mensaje: z.string().min(1),
});

router.post('/', validate(correoSchema), correosController.crearYEnviar.bind(correosController));
router.post('/reintentar/:solicitudId', correosController.reintentar.bind(correosController));
router.get('/pendientes', correosController.pendientes.bind(correosController));
router.get('/bitacora/:solicitudId', correosController.bitacora.bind(correosController));

export default router;
