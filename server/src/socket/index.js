import { Server } from 'socket.io';
import mongoose from 'mongoose';
import Queue from '../models/Queue.js';
import Ticket from '../models/Ticket.js';

let ioInstance = null;

export function getQueueRoom(queueId) {
  return `queue:${queueId}`;
}

function extractQueueId(payload) {
  if (typeof payload === 'string') return payload.trim();
  if (payload && typeof payload.queueId === 'string') return payload.queueId.trim();
  return '';
}

/**
 * Builds a minimal, public-safe queue snapshot for real-time broadcasts.
 * Never includes customerMobile, cancelToken, cancelTokenHash, customerId, or passwordHash.
 */
export async function buildQueueSnapshot(queueId) {
  const queue = await Queue.findById(queueId).select('name prefix status avgServiceTimeSec');
  if (!queue) return null;

  const [waitingCount, servingTicket] = await Promise.all([
    Ticket.countDocuments({ queueId: queue._id, status: 'waiting' }),
    Ticket.findOne({ queueId: queue._id, status: 'serving' }).select('ticketNumber calledAt'),
  ]);

  return {
    id: queue._id.toString(),
    name: queue.name,
    prefix: queue.prefix,
    status: queue.status,
    avgServiceTimeSec: queue.avgServiceTimeSec,
    waitingCount,
    currentlyServing: servingTicket
      ? {
          id: servingTicket._id.toString(),
          ticketNumber: servingTicket.ticketNumber,
          calledAt: servingTicket.calledAt,
        }
      : null,
  };
}

/**
 * Emits a safe `queue:updated` event to subscribers of `queue:<queueId>`.
 * No-ops gracefully when Socket.IO is not initialized (e.g., REST-only tests).
 */
export async function emitQueueUpdated(queueId, eventType) {
  if (!ioInstance) return;

  const snapshot = await buildQueueSnapshot(queueId);
  if (!snapshot) return;

  ioInstance.to(getQueueRoom(queueId.toString())).emit('queue:updated', {
    event: eventType,
    queue: snapshot,
    timestamp: new Date().toISOString(),
  });
}

export function initSocket(httpServer, { clientUrl = 'http://localhost:5173' } = {}) {
  const io = new Server(httpServer, {
    cors: {
      origin: clientUrl,
      methods: ['GET', 'POST', 'PATCH'],
    },
  });

  io.on('connection', (socket) => {
    socket.on('queue:join', async (payload, ack) => {
      try {
        const queueId = extractQueueId(payload);
        if (!mongoose.Types.ObjectId.isValid(queueId)) {
          const error = { ok: false, message: 'Invalid queue ID' };
          if (typeof ack === 'function') ack(error);
          else socket.emit('queue:error', error);
          return;
        }

        const exists = await Queue.exists({ _id: queueId });
        if (!exists) {
          const error = { ok: false, message: 'Queue not found' };
          if (typeof ack === 'function') ack(error);
          else socket.emit('queue:error', error);
          return;
        }

        const room = getQueueRoom(queueId);
        await socket.join(room);

        if (typeof ack === 'function') {
          ack({ ok: true, room, queueId });
        }
      } catch (_err) {
        const error = { ok: false, message: 'Unable to join queue room' };
        if (typeof ack === 'function') ack(error);
        else socket.emit('queue:error', error);
      }
    });

    socket.on('queue:leave', async (payload, ack) => {
      try {
        const queueId = extractQueueId(payload);
        if (!mongoose.Types.ObjectId.isValid(queueId)) {
          const error = { ok: false, message: 'Invalid queue ID' };
          if (typeof ack === 'function') ack(error);
          return;
        }

        const room = getQueueRoom(queueId);
        await socket.leave(room);

        if (typeof ack === 'function') {
          ack({ ok: true, room, queueId });
        }
      } catch (_err) {
        if (typeof ack === 'function') {
          ack({ ok: false, message: 'Unable to leave queue room' });
        }
      }
    });

    socket.on('disconnect', () => {
      // Socket.IO automatically removes disconnected sockets from all rooms.
    });
  });

  ioInstance = io;
  return io;
}

export function getIO() {
  return ioInstance;
}

export async function closeSocket() {
  if (!ioInstance) return;
  await new Promise((resolve) => ioInstance.close(resolve));
  ioInstance = null;
}
