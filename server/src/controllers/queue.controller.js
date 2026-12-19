import {
  createQueue,
  listQueues,
  getQueueDetails,
  pauseQueue,
  resumeQueue,
  closeQueue,
  getOperationalMetrics,
} from '../services/queue.service.js';
import { joinQueue, callNextTicket } from '../services/ticket.service.js';

export async function createQueueHandler(req, res, next) {
  try {
    const queue = await createQueue(req.body, req.user.id);
    return res.status(201).json({ status: 'ok', queue });
  } catch (err) {
    return next(err);
  }
}

export async function listQueuesHandler(req, res, next) {
  try {
    const { status } = req.query;
    const queues = await listQueues({ status });
    return res.status(200).json({ status: 'ok', queues });
  } catch (err) {
    return next(err);
  }
}

export async function getQueueDetailsHandler(req, res, next) {
  try {
    const queue = await getQueueDetails(req.params.id);
    return res.status(200).json({ status: 'ok', queue });
  } catch (err) {
    return next(err);
  }
}

export async function pauseQueueHandler(req, res, next) {
  try {
    const queue = await pauseQueue(req.params.id);
    return res.status(200).json({ status: 'ok', queue });
  } catch (err) {
    return next(err);
  }
}

export async function resumeQueueHandler(req, res, next) {
  try {
    const queue = await resumeQueue(req.params.id);
    return res.status(200).json({ status: 'ok', queue });
  } catch (err) {
    return next(err);
  }
}

export async function closeQueueHandler(req, res, next) {
  try {
    const queue = await closeQueue(req.params.id);
    return res.status(200).json({ status: 'ok', queue });
  } catch (err) {
    return next(err);
  }
}

export async function joinQueueHandler(req, res, next) {
  try {
    const ticket = await joinQueue(req.params.id, {
      ...req.body,
      customerId: req.user?.id,
    });
    return res.status(201).json({ status: 'ok', ticket });
  } catch (err) {
    return next(err);
  }
}

export async function callNextTicketHandler(req, res, next) {
  try {
    const ticket = await callNextTicket(req.params.id);
    return res.status(200).json({ status: 'ok', ticket });
  } catch (err) {
    return next(err);
  }
}

export async function getMetricsHandler(req, res, next) {
  try {
    const metrics = await getOperationalMetrics();
    return res.status(200).json({ status: 'ok', metrics });
  } catch (err) {
    return next(err);
  }
}
