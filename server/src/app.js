import express from 'express';
import cors from 'cors';
import healthRoutes from './routes/health.routes.js';
import authRoutes from './routes/auth.routes.js';
import queueRoutes from './routes/queue.routes.js';
import ticketRoutes from './routes/ticket.routes.js';
import { notFoundHandler, errorHandler } from './middleware/errorHandler.js';

export function createApp(options = {}) {
  const app = express();
  const clientUrl = options.clientUrl || process.env.CLIENT_URL || 'http://localhost:5173';

  app.use(cors({ origin: clientUrl }));
  app.use(express.json());

  app.use('/api/health', healthRoutes);
  app.use('/api/auth', authRoutes);
  app.use('/api/queues', queueRoutes);
  app.use('/api/tickets', ticketRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

const app = createApp();
export default app;
