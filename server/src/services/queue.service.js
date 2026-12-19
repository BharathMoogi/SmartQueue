import Queue from '../models/Queue.js';
import Ticket from '../models/Ticket.js';
import { AppError } from '../middleware/errorHandler.js';
import { emitQueueUpdated } from '../socket/index.js';

function formatQueue(queue, stats = {}) {
  return {
    id: queue._id.toString(),
    name: queue.name,
    description: queue.description,
    prefix: queue.prefix,
    status: queue.status,
    avgServiceTimeSec: queue.avgServiceTimeSec,
    lastTicketSeq: queue.lastTicketSeq,
    createdBy: queue.createdBy.toString(),
    createdAt: queue.createdAt,
    updatedAt: queue.updatedAt,
    waitingCount: stats.waitingCount ?? 0,
    currentlyServing: stats.currentlyServing ?? null,
  };
}

export async function createQueue(data, adminUserId) {
  const queue = await Queue.create({
    name: data.name,
    description: data.description ?? '',
    prefix: data.prefix,
    avgServiceTimeSec: data.avgServiceTimeSec ?? 300,
    status: 'open',
    lastTicketSeq: 0,
    createdBy: adminUserId,
  });

  return formatQueue(queue);
}

export async function listQueues({ status } = {}) {
  const filter = status ? { status } : {};
  const queues = await Queue.find(filter).sort({ createdAt: -1 });

  if (queues.length === 0) {
    return [];
  }

  const queueIds = queues.map((q) => q._id);
  const activeTickets = await Ticket.find({
    queueId: { $in: queueIds },
    status: { $in: ['waiting', 'serving'] },
  }).select('queueId status ticketNumber calledAt');

  const statsMap = new Map();
  for (const ticket of activeTickets) {
    const qId = ticket.queueId.toString();
    if (!statsMap.has(qId)) {
      statsMap.set(qId, { waitingCount: 0, currentlyServing: null });
    }
    const entry = statsMap.get(qId);
    if (ticket.status === 'waiting') {
      entry.waitingCount += 1;
    } else if (ticket.status === 'serving') {
      entry.currentlyServing = {
        id: ticket._id.toString(),
        ticketNumber: ticket.ticketNumber,
        calledAt: ticket.calledAt,
      };
    }
  }

  return queues.map((q) => formatQueue(q, statsMap.get(q._id.toString())));
}

export async function getQueueDetails(queueId) {
  const queue = await Queue.findById(queueId);
  if (!queue) {
    throw new AppError('Queue not found', 404);
  }

  const [waitingCount, servingTicket] = await Promise.all([
    Ticket.countDocuments({ queueId: queue._id, status: 'waiting' }),
    Ticket.findOne({ queueId: queue._id, status: 'serving' }).select('ticketNumber calledAt'),
  ]);

  return formatQueue(queue, {
    waitingCount,
    currentlyServing: servingTicket
      ? {
          id: servingTicket._id.toString(),
          ticketNumber: servingTicket.ticketNumber,
          calledAt: servingTicket.calledAt,
        }
      : null,
  });
}

async function transitionQueueStatus(queueId, expectedStatusFilter, targetStatus, invalidMsgBuilder) {
  const updated = await Queue.findOneAndUpdate(
    { _id: queueId, status: expectedStatusFilter },
    { $set: { status: targetStatus } },
    { new: true },
  );

  if (!updated) {
    const existing = await Queue.findById(queueId);
    if (!existing) {
      throw new AppError('Queue not found', 404);
    }
    throw new AppError(invalidMsgBuilder(existing.status), 400);
  }

  return getQueueDetails(updated._id);
}

export async function pauseQueue(queueId) {
  const details = await transitionQueueStatus(
    queueId,
    'open',
    'paused',
    (current) => (current === 'closed' ? 'Cannot pause a closed queue' : 'Queue is already paused'),
  );
  await emitQueueUpdated(details.id, 'queue:paused');
  return details;
}

export async function resumeQueue(queueId) {
  const details = await transitionQueueStatus(
    queueId,
    'paused',
    'open',
    (current) => (current === 'closed' ? 'Cannot resume a closed queue' : 'Queue is already open'),
  );
  await emitQueueUpdated(details.id, 'queue:resumed');
  return details;
}

export async function closeQueue(queueId) {
  const details = await transitionQueueStatus(
    queueId,
    { $ne: 'closed' },
    'closed',
    () => 'Queue is already closed',
  );
  await emitQueueUpdated(details.id, 'queue:closed');
  return details;
}

export async function getOperationalMetrics() {
  const counts = await Ticket.aggregate([
    { $group: { _id: '$status', count: { $sum: 1 } } },
  ]);

  const metrics = {
    waiting: 0,
    serving: 0,
    completed: 0,
    no_show: 0,
    cancelled: 0,
  };

  for (const row of counts) {
    if (row._id in metrics) {
      metrics[row._id] = row.count;
    }
  }

  return metrics;
}
