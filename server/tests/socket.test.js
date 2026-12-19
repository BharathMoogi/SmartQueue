import http from 'http';
import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { io as ioClient } from 'socket.io-client';
import { createApp } from '../src/app.js';
import { initSocket, closeSocket } from '../src/socket/index.js';
import User from '../src/models/User.js';
import Queue from '../src/models/Queue.js';
import Ticket from '../src/models/Ticket.js';

let mongoServer;
let httpServer;
let baseUrl;
let adminToken;
let staffToken;
let socketsToCleanup = [];

function connectClient() {
  const socket = ioClient(baseUrl, {
    transports: ['websocket'],
    forceNew: true,
  });
  socketsToCleanup.push(socket);
  return new Promise((resolve, reject) => {
    socket.on('connect', () => resolve(socket));
    socket.on('connect_error', reject);
  });
}

function waitForEvent(socket, eventName, timeoutMs = 3000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`Timed out waiting for event "${eventName}"`));
    }, timeoutMs);

    socket.once(eventName, (data) => {
      clearTimeout(timer);
      resolve(data);
    });
  });
}

beforeAll(async () => {
  process.env.JWT_SECRET = 'vitest-only-secret-key-do-not-use-in-prod';
  process.env.JWT_EXPIRES_IN = '1h';

  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
  await Promise.all([User.syncIndexes(), Queue.syncIndexes(), Ticket.syncIndexes()]);

  const app = createApp({ clientUrl: '*' });
  httpServer = http.createServer(app);
  initSocket(httpServer, { clientUrl: '*' });

  await new Promise((resolve) => httpServer.listen(0, resolve));
  const { port } = httpServer.address();
  baseUrl = `http://127.0.0.1:${port}`;
}, 180000);

afterEach(() => {
  for (const s of socketsToCleanup) {
    s.removeAllListeners();
    if (s.connected) s.disconnect();
    else s.close();
  }
  socketsToCleanup = [];
});

afterAll(async () => {
  for (const s of socketsToCleanup) {
    s.removeAllListeners();
    s.disconnect();
  }
  socketsToCleanup = [];
  await closeSocket();
  httpServer.closeAllConnections?.();
  await new Promise((resolve) => httpServer.close(resolve));
  await mongoose.disconnect();
  if (mongoServer) {
    await mongoServer.stop();
  }
});

beforeEach(async () => {
  for (const s of socketsToCleanup) {
    if (s.connected) s.disconnect();
  }
  socketsToCleanup = [];

  await Promise.all([User.deleteMany({}), Queue.deleteMany({}), Ticket.deleteMany({})]);

  const passwordHash = await bcrypt.hash('Password123!', 10);
  await User.create([
    { name: 'Admin', email: 'admin@test.com', passwordHash, role: 'admin' },
    { name: 'Staff', email: 'staff@test.com', passwordHash, role: 'staff' },
  ]);

  const [adminLogin, staffLogin] = await Promise.all([
    request(baseUrl).post('/api/auth/login').send({ email: 'admin@test.com', password: 'Password123!' }),
    request(baseUrl).post('/api/auth/login').send({ email: 'staff@test.com', password: 'Password123!' }),
  ]);

  adminToken = adminLogin.body.token;
  staffToken = staffLogin.body.token;
});

async function createSampleQueue(name = 'Main Queue', prefix = 'A') {
  const res = await request(baseUrl)
    .post('/api/queues')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ name, prefix, avgServiceTimeSec: 300 });
  return res.body.queue;
}

describe('Socket.IO Real-Time Queue Sync', () => {
  it('connects, joins a valid queue room, leaves, and disconnects cleanly', async () => {
    const queue = await createSampleQueue();
    const client = await connectClient();

    expect(client.connected).toBe(true);

    const joinAck = await client.emitWithAck('queue:join', { queueId: queue.id });
    expect(joinAck).toEqual({
      ok: true,
      room: `queue:${queue.id}`,
      queueId: queue.id,
    });

    const leaveAck = await client.emitWithAck('queue:leave', { queueId: queue.id });
    expect(leaveAck).toEqual({
      ok: true,
      room: `queue:${queue.id}`,
      queueId: queue.id,
    });

    client.disconnect();
    expect(client.connected).toBe(false);
  });

  it('rejects invalid queue IDs and non-existent queues', async () => {
    const client = await connectClient();

    const invalidAck = await client.emitWithAck('queue:join', { queueId: 'not-an-id' });
    expect(invalidAck.ok).toBe(false);
    expect(invalidAck.message).toMatch(/invalid/i);

    const missingId = new mongoose.Types.ObjectId().toString();
    const missingAck = await client.emitWithAck('queue:join', { queueId: missingId });
    expect(missingAck.ok).toBe(false);
    expect(missingAck.message).toMatch(/not found/i);
  });

  it('broadcasts safe queue:updated payloads only to subscribers of that queue', async () => {
    const q1 = await createSampleQueue('Queue One', 'A');
    const q2 = await createSampleQueue('Queue Two', 'B');

    const clientQ1 = await connectClient();
    const clientQ2 = await connectClient();

    await clientQ1.emitWithAck('queue:join', { queueId: q1.id });
    await clientQ2.emitWithAck('queue:join', { queueId: q2.id });

    let q2ReceivedCount = 0;
    clientQ2.on('queue:updated', () => {
      q2ReceivedCount += 1;
    });

    // 1. Join Q1
    const joinedEventPromise = waitForEvent(clientQ1, 'queue:updated');
    const joinRes = await request(baseUrl)
      .post(`/api/queues/${q1.id}/join`)
      .send({ customerName: 'Guest Secret', customerMobile: '9998887776' });
    expect(joinRes.status).toBe(201);
    const joinedEvent = await joinedEventPromise;

    expect(joinedEvent.event).toBe('ticket:joined');
    expect(joinedEvent.queue).toMatchObject({
      id: q1.id,
      name: 'Queue One',
      prefix: 'A',
      status: 'open',
      waitingCount: 1,
      currentlyServing: null,
    });

    // Verify no sensitive fields are leaked
    const serialized = JSON.stringify(joinedEvent);
    expect(serialized).not.toContain('9998887776');
    expect(serialized).not.toContain('cancelToken');
    expect(serialized).not.toContain('cancelTokenHash');
    expect(serialized).not.toContain('passwordHash');
    expect(serialized).not.toContain('customerMobile');

    // 2. Call next on Q1
    const calledEventPromise = waitForEvent(clientQ1, 'queue:updated');
    await request(baseUrl)
      .post(`/api/queues/${q1.id}/call-next`)
      .set('Authorization', `Bearer ${staffToken}`);
    const calledEvent = await calledEventPromise;
    expect(calledEvent.event).toBe('ticket:called');
    expect(calledEvent.queue.waitingCount).toBe(0);
    expect(calledEvent.queue.currentlyServing.ticketNumber).toBe('A-001');

    // 3. Complete ticket on Q1
    const completedEventPromise = waitForEvent(clientQ1, 'queue:updated');
    await request(baseUrl)
      .patch(`/api/tickets/${joinRes.body.ticket.id}/complete`)
      .set('Authorization', `Bearer ${staffToken}`);
    const completedEvent = await completedEventPromise;
    expect(completedEvent.event).toBe('ticket:completed');
    expect(completedEvent.queue.currentlyServing).toBeNull();

    // 4. Pause & Resume Q1
    const pausedEventPromise = waitForEvent(clientQ1, 'queue:updated');
    await request(baseUrl)
      .patch(`/api/queues/${q1.id}/pause`)
      .set('Authorization', `Bearer ${staffToken}`);
    const pausedEvent = await pausedEventPromise;
    expect(pausedEvent.event).toBe('queue:paused');
    expect(pausedEvent.queue.status).toBe('paused');

    const resumedEventPromise = waitForEvent(clientQ1, 'queue:updated');
    await request(baseUrl)
      .patch(`/api/queues/${q1.id}/resume`)
      .set('Authorization', `Bearer ${staffToken}`);
    const resumedEvent = await resumedEventPromise;
    expect(resumedEvent.event).toBe('queue:resumed');
    expect(resumedEvent.queue.status).toBe('open');

    // 5. Close Q1
    const closedEventPromise = waitForEvent(clientQ1, 'queue:updated');
    await request(baseUrl)
      .patch(`/api/queues/${q1.id}/close`)
      .set('Authorization', `Bearer ${adminToken}`);
    const closedEvent = await closedEventPromise;
    expect(closedEvent.event).toBe('queue:closed');
    expect(closedEvent.queue.status).toBe('closed');

    // Confirm unrelated Q2 subscriber received zero events
    await new Promise((r) => setTimeout(r, 100));
    expect(q2ReceivedCount).toBe(0);
  });
});
