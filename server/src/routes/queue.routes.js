import { Router } from 'express';
import {
  createQueueHandler,
  listQueuesHandler,
  getQueueDetailsHandler,
  pauseQueueHandler,
  resumeQueueHandler,
  closeQueueHandler,
  joinQueueHandler,
  callNextTicketHandler,
  getMetricsHandler,
} from '../controllers/queue.controller.js';
import { authenticate, authorize, optionalAuthenticate } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { createQueueSchema, joinQueueSchema } from '../validators/queue.validator.js';

const router = Router();

router.get('/', listQueuesHandler);
router.get('/metrics', authenticate, authorize('admin'), getMetricsHandler);
router.get('/:id', getQueueDetailsHandler);

router.post('/', authenticate, authorize('admin'), validate(createQueueSchema), createQueueHandler);
router.patch('/:id/pause', authenticate, authorize('staff', 'admin'), pauseQueueHandler);
router.patch('/:id/resume', authenticate, authorize('staff', 'admin'), resumeQueueHandler);
router.patch('/:id/close', authenticate, authorize('admin'), closeQueueHandler);

router.post('/:id/join', optionalAuthenticate, validate(joinQueueSchema), joinQueueHandler);
router.post('/:id/call-next', authenticate, authorize('staff', 'admin'), callNextTicketHandler);

export default router;
