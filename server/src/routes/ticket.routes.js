import { Router } from 'express';
import {
  getTicketDetailsHandler,
  getTicketPositionHandler,
  cancelTicketHandler,
  completeTicketHandler,
  markNoShowHandler,
} from '../controllers/ticket.controller.js';
import { authenticate, authorize, optionalAuthenticate } from '../middleware/auth.js';

const router = Router();

router.get('/:id', getTicketDetailsHandler);
router.get('/:id/position', getTicketPositionHandler);
router.patch('/:id/cancel', optionalAuthenticate, cancelTicketHandler);

router.patch('/:id/complete', authenticate, authorize('staff', 'admin'), completeTicketHandler);
router.patch('/:id/no-show', authenticate, authorize('staff', 'admin'), markNoShowHandler);

export default router;
