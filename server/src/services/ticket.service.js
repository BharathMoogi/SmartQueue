import crypto from 'crypto';
import Queue from '../models/Queue.js';
import Ticket from '../models/Ticket.js';
import { AppError } from '../middleware/errorHandler.js';
import { emitQueueUpdated } from '../socket/index.js';

function hashCancelToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function verifyCancelToken(providedToken, storedHash) {
  if (!providedToken || !storedHash) return false;
  const providedHash = Buffer.from(hashCancelToken(providedToken), 'hex');
  const expectedHash = Buffer.from(storedHash, 'hex');
  if (providedHash.length !== expectedHash.length) return false;
  return crypto.timingSafeEqual(providedHash, expectedHash);
}

function formatTicket(ticket, extra = {}) {
  return {
    id: ticket._id.toString(),
    queueId: ticket.queueId.toString(),
    ticketNumber: ticket.ticketNumber,
    seq: ticket.seq,
    customerName: ticket.customerName,
    status: ticket.status,
    joinedAt: ticket.joinedAt,
    calledAt: ticket.calledAt,
    completedAt: ticket.completedAt,
    ...extra,
  };
}

async function computePositionAndWait(ticket, queue) {
  if (ticket.status !== 'waiting') {
    return { position: null, estimatedWaitSec: 0 };
  }

  const [aheadCount, servingExists] = await Promise.all([
    Ticket.countDocuments({
      queueId: ticket.queueId,
      status: 'waiting',
      seq: { $lt: ticket.seq },
    }),
    Ticket.exists({ queueId: ticket.queueId, status: 'serving' }),
  ]);

  const position = aheadCount + 1;
  const estimatedWaitSec = (aheadCount + (servingExists ? 1 : 0)) * queue.avgServiceTimeSec;

  return { position, estimatedWaitSec };
}

export async function joinQueue(queueId, { customerName, customerMobile, customerId }) {
  const normalizedMobile = customerMobile?.trim() || undefined;

  if (normalizedMobile || customerId) {
    const duplicateOrConditions = [];
    if (normalizedMobile) duplicateOrConditions.push({ customerMobile: normalizedMobile });
    if (customerId) duplicateOrConditions.push({ customerId });

    const existingActive = await Ticket.findOne({
      queueId,
      status: { $in: ['waiting', 'serving'] },
      $or: duplicateOrConditions,
    });

    if (existingActive) {
      throw new AppError('You already have an active ticket in this queue', 409);
    }
  }

  // Atomically ensure the queue is open and allocate the next sequence number.
  const queue = await Queue.findOneAndUpdate(
    { _id: queueId, status: 'open' },
    { $inc: { lastTicketSeq: 1 } },
    { new: true },
  );

  if (!queue) {
    const existingQueue = await Queue.findById(queueId);
    if (!existingQueue) {
      throw new AppError('Queue not found', 404);
    }
    throw new AppError(`Queue is currently ${existingQueue.status} and not accepting new tickets`, 400);
  }

  const seq = queue.lastTicketSeq;
  const ticketNumber = `${queue.prefix}-${String(seq).padStart(3, '0')}`;
  const cancelToken = !customerId ? crypto.randomBytes(24).toString('hex') : undefined;
  const cancelTokenHash = cancelToken ? hashCancelToken(cancelToken) : undefined;

  let ticket;
  try {
    ticket = await Ticket.create({
      queueId: queue._id,
      ticketNumber,
      seq,
      customerName: customerName.trim(),
      ...(normalizedMobile ? { customerMobile: normalizedMobile } : {}),
      ...(customerId ? { customerId } : {}),
      ...(cancelTokenHash ? { cancelTokenHash } : {}),
      status: 'waiting',
      joinedAt: new Date(),
    });
  } catch (err) {
    if (err.code === 11000) {
      throw new AppError('You already have an active ticket in this queue', 409);
    }
    throw err;
  }

  const metrics = await computePositionAndWait(ticket, queue);
  await emitQueueUpdated(queue._id, 'ticket:joined');
  return formatTicket(ticket, {
    ...metrics,
    ...(cancelToken ? { cancelToken } : {}),
  });
}

export async function getTicketDetails(ticketId) {
  const ticket = await Ticket.findById(ticketId);
  if (!ticket) {
    throw new AppError('Ticket not found', 404);
  }

  const queue = await Queue.findById(ticket.queueId);
  if (!queue) {
    throw new AppError('Queue not found', 404);
  }

  const metrics = await computePositionAndWait(ticket, queue);
  return formatTicket(ticket, metrics);
}

export async function getTicketPosition(ticketId) {
  const ticket = await Ticket.findById(ticketId);
  if (!ticket) {
    throw new AppError('Ticket not found', 404);
  }

  const queue = await Queue.findById(ticket.queueId);
  if (!queue) {
    throw new AppError('Queue not found', 404);
  }

  const { position, estimatedWaitSec } = await computePositionAndWait(ticket, queue);
  return {
    ticketId: ticket._id.toString(),
    queueId: ticket.queueId.toString(),
    ticketNumber: ticket.ticketNumber,
    status: ticket.status,
    position,
    estimatedWaitSec,
  };
}

export async function cancelTicket(ticketId, { user, cancelToken } = {}) {
  const existing = await Ticket.findById(ticketId).select('+cancelTokenHash');
  if (!existing) {
    throw new AppError('Ticket not found', 404);
  }

  const isStaffOrAdmin = user && (user.role === 'staff' || user.role === 'admin');
  const isOwnerUser = Boolean(
    user && existing.customerId && existing.customerId.toString() === user.id,
  );
  const isValidGuestToken = verifyCancelToken(cancelToken, existing.cancelTokenHash);

  if (!isStaffOrAdmin && !isOwnerUser && !isValidGuestToken) {
    throw new AppError('You are not authorized to cancel this ticket', 403);
  }

  const updated = await Ticket.findOneAndUpdate(
    { _id: ticketId, status: 'waiting' },
    { $set: { status: 'cancelled', completedAt: new Date() } },
    { new: true },
  );

  if (!updated) {
    throw new AppError(`Only waiting tickets can be cancelled (current status: ${existing.status})`, 400);
  }

  await emitQueueUpdated(updated.queueId, 'ticket:cancelled');
  return formatTicket(updated, { position: null, estimatedWaitSec: 0 });
}

export async function callNextTicket(queueId) {
  const queue = await Queue.findById(queueId);
  if (!queue) {
    throw new AppError('Queue not found', 404);
  }

  const alreadyServing = await Ticket.exists({ queueId, status: 'serving' });
  if (alreadyServing) {
    throw new AppError('A ticket is already being served in this queue', 409);
  }

  try {
    const nextTicket = await Ticket.findOneAndUpdate(
      { queueId, status: 'waiting' },
      { $set: { status: 'serving', calledAt: new Date() } },
      { sort: { seq: 1 }, new: true },
    );

    if (!nextTicket) {
      throw new AppError('No waiting tickets in this queue', 404);
    }

    await emitQueueUpdated(nextTicket.queueId, 'ticket:called');
    return formatTicket(nextTicket);
  } catch (err) {
    // Partial unique index enforces at most one 'serving' ticket per queue under concurrent calls.
    if (err.code === 11000) {
      throw new AppError('A ticket is already being served in this queue', 409);
    }
    throw err;
  }
}

async function finishServingTicket(ticketId, targetStatus) {
  const updated = await Ticket.findOneAndUpdate(
    { _id: ticketId, status: 'serving' },
    { $set: { status: targetStatus, completedAt: new Date() } },
    { new: true },
  );

  if (!updated) {
    const existing = await Ticket.findById(ticketId);
    if (!existing) {
      throw new AppError('Ticket not found', 404);
    }
    throw new AppError(
      `Only a serving ticket can be marked as ${targetStatus} (current status: ${existing.status})`,
      400,
    );
  }

  await emitQueueUpdated(updated.queueId, targetStatus === 'completed' ? 'ticket:completed' : 'ticket:no_show');
  return formatTicket(updated);
}

export async function completeTicket(ticketId) {
  return finishServingTicket(ticketId, 'completed');
}

export async function markNoShow(ticketId) {
  return finishServingTicket(ticketId, 'no_show');
}
