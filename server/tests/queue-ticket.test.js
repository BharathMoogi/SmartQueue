import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { MongoMemoryServer } from 'mongodb-memory-server';
import app from '../src/app.js';
import User from '../src/models/User.js';
import Queue from '../src/models/Queue.js';
import Ticket from '../src/models/Ticket.js';

let mongoServer;
let adminToken;
let staffToken;
let customerToken;

beforeAll(async () => {
  process.env.JWT_SECRET = 'vitest-only-secret-key-do-not-use-in-prod';
  process.env.JWT_EXPIRES_IN = '1h';

  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
  await Promise.all([User.syncIndexes(), Queue.syncIndexes(), Ticket.syncIndexes()]);
}, 180000);

afterAll(async () => {
  await mongoose.disconnect();
  if (mongoServer) {
    await mongoServer.stop();
  }
});

beforeEach(async () => {
  await Promise.all([User.deleteMany({}), Queue.deleteMany({}), Ticket.deleteMany({})]);

  const passwordHash = await bcrypt.hash('Password123!', 10);
  await User.create([
    { name: 'Admin', email: 'admin@test.com', passwordHash, role: 'admin' },
    { name: 'Staff', email: 'staff@test.com', passwordHash, role: 'staff' },
    { name: 'Customer', email: 'customer@test.com', passwordHash, role: 'customer' },
  ]);

  const [adminLogin, staffLogin, customerLogin] = await Promise.all([
    request(app).post('/api/auth/login').send({ email: 'admin@test.com', password: 'Password123!' }),
    request(app).post('/api/auth/login').send({ email: 'staff@test.com', password: 'Password123!' }),
    request(app).post('/api/auth/login').send({ email: 'customer@test.com', password: 'Password123!' }),
  ]);

  adminToken = adminLogin.body.token;
  staffToken = staffLogin.body.token;
  customerToken = customerLogin.body.token;
});

async function createSampleQueue(overrides = {}) {
  const res = await request(app)
    .post('/api/queues')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      name: 'General OPD',
      description: 'Outpatient consultation',
      prefix: 'A',
      avgServiceTimeSec: 300,
      ...overrides,
    });
  return res.body.queue;
}

describe('Queue Management & Access Control', () => {
  it('allows admin to create a queue and blocks staff/customer/anonymous users', async () => {
    const anonRes = await request(app).post('/api/queues').send({ name: 'Q1', prefix: 'A' });
    expect(anonRes.status).toBe(401);

    const custRes = await request(app)
      .post('/api/queues')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ name: 'Q1', prefix: 'A' });
    expect(custRes.status).toBe(403);

    const staffRes = await request(app)
      .post('/api/queues')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ name: 'Q1', prefix: 'A' });
    expect(staffRes.status).toBe(403);

    const adminRes = await request(app)
      .post('/api/queues')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'General Desk', prefix: 'gd', avgServiceTimeSec: 240 });

    expect(adminRes.status).toBe(201);
    expect(adminRes.body.queue).toMatchObject({
      name: 'General Desk',
      prefix: 'GD',
      status: 'open',
      avgServiceTimeSec: 240,
      lastTicketSeq: 0,
    });
  });

  it('supports pause/resume by staff and prevents joining paused or closed queues', async () => {
    const queue = await createSampleQueue();

    const pauseRes = await request(app)
      .patch(`/api/queues/${queue.id}/pause`)
      .set('Authorization', `Bearer ${staffToken}`);
    expect(pauseRes.status).toBe(200);
    expect(pauseRes.body.queue.status).toBe('paused');

    const joinPaused = await request(app)
      .post(`/api/queues/${queue.id}/join`)
      .send({ customerName: 'Guest One' });
    expect(joinPaused.status).toBe(400);

    const resumeRes = await request(app)
      .patch(`/api/queues/${queue.id}/resume`)
      .set('Authorization', `Bearer ${staffToken}`);
    expect(resumeRes.status).toBe(200);
    expect(resumeRes.body.queue.status).toBe('open');

    const staffClose = await request(app)
      .patch(`/api/queues/${queue.id}/close`)
      .set('Authorization', `Bearer ${staffToken}`);
    expect(staffClose.status).toBe(403);

    const adminClose = await request(app)
      .patch(`/api/queues/${queue.id}/close`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminClose.status).toBe(200);
    expect(adminClose.body.queue.status).toBe('closed');

    const joinClosed = await request(app)
      .post(`/api/queues/${queue.id}/join`)
      .send({ customerName: 'Guest Two' });
    expect(joinClosed.status).toBe(400);
  });
});

describe('Guest Joining, Sequential & Concurrent Ticket Generation', () => {
  it('allows guest joining without auth, generates sequential tickets, and hides mobile PII', async () => {
    const queue = await createSampleQueue();

    const t1 = await request(app)
      .post(`/api/queues/${queue.id}/join`)
      .send({ customerName: 'Guest One', customerMobile: '9876543210' });
    const t2 = await request(app)
      .post(`/api/queues/${queue.id}/join`)
      .send({ customerName: 'Guest Two' });

    expect(t1.status).toBe(201);
    expect(t1.body.ticket).toMatchObject({
      ticketNumber: 'A-001',
      seq: 1,
      status: 'waiting',
      position: 1,
      estimatedWaitSec: 0,
    });
    expect(t1.body.ticket.customerMobile).toBeUndefined();

    expect(t2.status).toBe(201);
    expect(t2.body.ticket).toMatchObject({
      ticketNumber: 'A-002',
      seq: 2,
      status: 'waiting',
      position: 2,
      estimatedWaitSec: 300,
    });

    const details = await request(app).get(`/api/tickets/${t1.body.ticket.id}`);
    expect(details.status).toBe(200);
    expect(details.body.ticket.customerMobile).toBeUndefined();
  });

  it('generates strictly unique sequential ticket numbers under concurrent joins', async () => {
    const queue = await createSampleQueue({ prefix: 'C' });

    const joinPromises = Array.from({ length: 10 }, (_, idx) =>
      request(app)
        .post(`/api/queues/${queue.id}/join`)
        .send({ customerName: `Concurrent Guest ${idx + 1}` }),
    );

    const results = await Promise.all(joinPromises);
    for (const res of results) {
      expect(res.status).toBe(201);
    }

    const seqs = results.map((r) => r.body.ticket.seq).sort((a, b) => a - b);
    const numbers = new Set(results.map((r) => r.body.ticket.ticketNumber));

    expect(seqs).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(numbers.size).toBe(10);
  });

  it('prevents duplicate active tickets for the same mobile or user in a queue', async () => {
    const queue = await createSampleQueue();

    const firstMobile = await request(app)
      .post(`/api/queues/${queue.id}/join`)
      .send({ customerName: 'Riya', customerMobile: '9998887776' });
    expect(firstMobile.status).toBe(201);

    const dupMobile = await request(app)
      .post(`/api/queues/${queue.id}/join`)
      .send({ customerName: 'Riya Again', customerMobile: '9998887776' });
    expect(dupMobile.status).toBe(409);

    // Authenticated customer duplicate prevention
    const firstAuth = await request(app)
      .post(`/api/queues/${queue.id}/join`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ customerName: 'Logged Customer' });
    expect(firstAuth.status).toBe(201);

    const dupAuth = await request(app)
      .post(`/api/queues/${queue.id}/join`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ customerName: 'Logged Customer' });
    expect(dupAuth.status).toBe(409);

    // After cancelling, the customer can join again
    await request(app)
      .patch(`/api/tickets/${firstAuth.body.ticket.id}/cancel`)
      .set('Authorization', `Bearer ${customerToken}`);
    const rejoin = await request(app)
      .post(`/api/queues/${queue.id}/join`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ customerName: 'Logged Customer' });
    expect(rejoin.status).toBe(201);
  });

  it('allows multiple guests without mobile numbers to join the same queue', async () => {
    const queue = await createSampleQueue();

    const g1 = await request(app)
      .post(`/api/queues/${queue.id}/join`)
      .send({ customerName: 'Anon One' });
    const g2 = await request(app)
      .post(`/api/queues/${queue.id}/join`)
      .send({ customerName: 'Anon Two' });
    const g3 = await request(app)
      .post(`/api/queues/${queue.id}/join`)
      .send({ customerName: 'Anon Three', customerMobile: '' });

    expect(g1.status).toBe(201);
    expect(g2.status).toBe(201);
    expect(g3.status).toBe(201);
    expect([g1.body.ticket.seq, g2.body.ticket.seq, g3.body.ticket.seq]).toEqual([1, 2, 3]);
  });
});

describe('Ticket Lifecycle, Position Recalculation & Call-Next Concurrency', () => {
  it('enforces cancellation authorization for guest and authenticated tickets without leaking tokens', async () => {
    const queue = await createSampleQueue();

    // Guest ticket returns cancelToken once on join
    const guestJoin = await request(app)
      .post(`/api/queues/${queue.id}/join`)
      .send({ customerName: 'Guest Owner' });
    const guestTicketId = guestJoin.body.ticket.id;
    const guestToken = guestJoin.body.ticket.cancelToken;
    expect(guestToken).toBeTypeOf('string');

    // Public ticket details & position never leak cancelToken or cancelTokenHash
    const details = await request(app).get(`/api/tickets/${guestTicketId}`);
    expect(details.body.ticket.cancelToken).toBeUndefined();
    expect(details.body.ticket.cancelTokenHash).toBeUndefined();

    const pos = await request(app).get(`/api/tickets/${guestTicketId}/position`);
    expect(pos.body.cancelToken).toBeUndefined();
    expect(pos.body.cancelTokenHash).toBeUndefined();

    // Reject missing or wrong cancel token
    const noToken = await request(app).patch(`/api/tickets/${guestTicketId}/cancel`);
    expect(noToken.status).toBe(403);

    const wrongToken = await request(app)
      .patch(`/api/tickets/${guestTicketId}/cancel`)
      .set('x-cancel-token', 'wrong-token');
    expect(wrongToken.status).toBe(403);

    // Reject another authenticated customer trying to cancel guest ticket
    const otherCustomerCancel = await request(app)
      .patch(`/api/tickets/${guestTicketId}/cancel`)
      .set('Authorization', `Bearer ${customerToken}`);
    expect(otherCustomerCancel.status).toBe(403);

    // Allow guest owner with valid token
    const validGuestCancel = await request(app)
      .patch(`/api/tickets/${guestTicketId}/cancel`)
      .set('x-cancel-token', guestToken);
    expect(validGuestCancel.status).toBe(200);
    expect(validGuestCancel.body.ticket.status).toBe('cancelled');
  });

  it('recalculates positions and wait times after cancellation', async () => {
    const queue = await createSampleQueue({ avgServiceTimeSec: 180 });

    const t1 = await request(app).post(`/api/queues/${queue.id}/join`).send({ customerName: 'One' });
    const t2 = await request(app).post(`/api/queues/${queue.id}/join`).send({ customerName: 'Two' });
    const t3 = await request(app).post(`/api/queues/${queue.id}/join`).send({ customerName: 'Three' });

    const posBefore = await request(app).get(`/api/tickets/${t3.body.ticket.id}/position`);
    expect(posBefore.status).toBe(200);
    expect(posBefore.body.position).toBe(3);
    expect(posBefore.body.estimatedWaitSec).toBe(360);

    const cancelRes = await request(app)
      .patch(`/api/tickets/${t2.body.ticket.id}/cancel`)
      .set('x-cancel-token', t2.body.ticket.cancelToken);
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.ticket.status).toBe('cancelled');

    const posAfter = await request(app).get(`/api/tickets/${t3.body.ticket.id}/position`);
    expect(posAfter.status).toBe(200);
    expect(posAfter.body.position).toBe(2);
    expect(posAfter.body.estimatedWaitSec).toBe(180);

    // t1 position remains 1
    const posT1 = await request(app).get(`/api/tickets/${t1.body.ticket.id}/position`);
    expect(posT1.body.position).toBe(1);
  });

  it('allows only one ticket in serving status under concurrent call-next requests', async () => {
    const queue = await createSampleQueue();

    await request(app).post(`/api/queues/${queue.id}/join`).send({ customerName: 'First' });
    await request(app).post(`/api/queues/${queue.id}/join`).send({ customerName: 'Second' });

    const [callA, callB] = await Promise.all([
      request(app)
        .post(`/api/queues/${queue.id}/call-next`)
        .set('Authorization', `Bearer ${staffToken}`),
      request(app)
        .post(`/api/queues/${queue.id}/call-next`)
        .set('Authorization', `Bearer ${adminToken}`),
    ]);

    const statuses = [callA.status, callB.status].sort((a, b) => a - b);
    expect(statuses).toEqual([200, 409]);

    const winner = callA.status === 200 ? callA.body.ticket : callB.body.ticket;
    expect(winner.seq).toBe(1);
    expect(winner.status).toBe('serving');

    const servingCount = await Ticket.countDocuments({ queueId: queue.id, status: 'serving' });
    const waitingCount = await Ticket.countDocuments({ queueId: queue.id, status: 'waiting' });
    expect(servingCount).toBe(1);
    expect(waitingCount).toBe(1);
  });

  it('handles complete and no_show transitions and rejects invalid state transitions', async () => {
    const queue = await createSampleQueue();

    const t1Res = await request(app).post(`/api/queues/${queue.id}/join`).send({ customerName: 'Alice' });
    const t2Res = await request(app).post(`/api/queues/${queue.id}/join`).send({ customerName: 'Bob' });
    const t1Id = t1Res.body.ticket.id;
    const t2Id = t2Res.body.ticket.id;

    // Cannot complete or mark no_show on a waiting ticket
    const earlyComplete = await request(app)
      .patch(`/api/tickets/${t1Id}/complete`)
      .set('Authorization', `Bearer ${staffToken}`);
    expect(earlyComplete.status).toBe(400);

    const earlyNoShow = await request(app)
      .patch(`/api/tickets/${t1Id}/no-show`)
      .set('Authorization', `Bearer ${staffToken}`);
    expect(earlyNoShow.status).toBe(400);

    // Call first ticket
    const call1 = await request(app)
      .post(`/api/queues/${queue.id}/call-next`)
      .set('Authorization', `Bearer ${staffToken}`);
    expect(call1.status).toBe(200);
    expect(call1.body.ticket.id).toBe(t1Id);

    // Cannot cancel a serving ticket (even with valid owner token)
    const cancelServing = await request(app)
      .patch(`/api/tickets/${t1Id}/cancel`)
      .set('x-cancel-token', t1Res.body.ticket.cancelToken);
    expect(cancelServing.status).toBe(400);

    // Complete first ticket
    const complete1 = await request(app)
      .patch(`/api/tickets/${t1Id}/complete`)
      .set('Authorization', `Bearer ${staffToken}`);
    expect(complete1.status).toBe(200);
    expect(complete1.body.ticket.status).toBe('completed');

    // Cannot complete an already completed ticket
    const doubleComplete = await request(app)
      .patch(`/api/tickets/${t1Id}/complete`)
      .set('Authorization', `Bearer ${staffToken}`);
    expect(doubleComplete.status).toBe(400);

    // Call second ticket and mark no_show
    const call2 = await request(app)
      .post(`/api/queues/${queue.id}/call-next`)
      .set('Authorization', `Bearer ${staffToken}`);
    expect(call2.status).toBe(200);
    expect(call2.body.ticket.id).toBe(t2Id);

    const noShow2 = await request(app)
      .patch(`/api/tickets/${t2Id}/no-show`)
      .set('Authorization', `Bearer ${staffToken}`);
    expect(noShow2.status).toBe(200);
    expect(noShow2.body.ticket.status).toBe('no_show');

    // Calling next on an empty queue returns 404
    const callEmpty = await request(app)
      .post(`/api/queues/${queue.id}/call-next`)
      .set('Authorization', `Bearer ${staffToken}`);
    expect(callEmpty.status).toBe(404);
  });

  it('enforces RBAC for staff/admin operations and returns accurate admin metrics', async () => {
    const queue = await createSampleQueue();

    // Customer cannot call staff operations or admin metrics
    const custCallNext = await request(app)
      .post(`/api/queues/${queue.id}/call-next`)
      .set('Authorization', `Bearer ${customerToken}`);
    expect(custCallNext.status).toBe(403);

    const custPause = await request(app)
      .patch(`/api/queues/${queue.id}/pause`)
      .set('Authorization', `Bearer ${customerToken}`);
    expect(custPause.status).toBe(403);

    const custMetrics = await request(app)
      .get('/api/queues/metrics')
      .set('Authorization', `Bearer ${customerToken}`);
    expect(custMetrics.status).toBe(403);

    // Staff cannot access admin metrics
    const staffMetrics = await request(app)
      .get('/api/queues/metrics')
      .set('Authorization', `Bearer ${staffToken}`);
    expect(staffMetrics.status).toBe(403);

    // Create 1 completed, 1 no_show, 1 cancelled, 1 serving, 1 waiting
    const j1 = await request(app).post(`/api/queues/${queue.id}/join`).send({ customerName: 'T1' });
    const j2 = await request(app).post(`/api/queues/${queue.id}/join`).send({ customerName: 'T2' });
    const j3 = await request(app).post(`/api/queues/${queue.id}/join`).send({ customerName: 'T3' });
    await request(app).post(`/api/queues/${queue.id}/join`).send({ customerName: 'T4' });
    await request(app).post(`/api/queues/${queue.id}/join`).send({ customerName: 'T5' });

    // Complete T1
    await request(app).post(`/api/queues/${queue.id}/call-next`).set('Authorization', `Bearer ${staffToken}`);
    await request(app).patch(`/api/tickets/${j1.body.ticket.id}/complete`).set('Authorization', `Bearer ${staffToken}`);

    // Mark T2 no_show
    await request(app).post(`/api/queues/${queue.id}/call-next`).set('Authorization', `Bearer ${staffToken}`);
    await request(app).patch(`/api/tickets/${j2.body.ticket.id}/no-show`).set('Authorization', `Bearer ${staffToken}`);

    // Cancel T3 (guest with valid token)
    await request(app)
      .patch(`/api/tickets/${j3.body.ticket.id}/cancel`)
      .set('x-cancel-token', j3.body.ticket.cancelToken);

    // Call T4 so it is serving; T5 remains waiting
    await request(app).post(`/api/queues/${queue.id}/call-next`).set('Authorization', `Bearer ${adminToken}`);

    const adminMetrics = await request(app)
      .get('/api/queues/metrics')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminMetrics.status).toBe(200);
    expect(adminMetrics.body.metrics).toEqual({
      waiting: 1,
      serving: 1,
      completed: 1,
      no_show: 1,
      cancelled: 1,
    });
  });
});
