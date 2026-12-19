import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import express from 'express';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { MongoMemoryServer } from 'mongodb-memory-server';
import app from '../src/app.js';
import User from '../src/models/User.js';
import { authenticate, authorize } from '../src/middleware/auth.js';
import { errorHandler } from '../src/middleware/errorHandler.js';

let mongoServer;

beforeAll(async () => {
  process.env.JWT_SECRET = 'vitest-only-secret-key-do-not-use-in-prod';
  process.env.JWT_EXPIRES_IN = '1h';

  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
}, 180000);

afterAll(async () => {
  await mongoose.disconnect();
  if (mongoServer) {
    await mongoServer.stop();
  }
});

beforeEach(async () => {
  await User.deleteMany({});
});

describe('Authentication API (/api/auth)', () => {
  it('registers a new customer, normalizes email, and never exposes passwordHash', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: '  Alice Johnson  ',
      email: '  Alice.Johnson@Example.COM ',
      password: 'Password123!',
      role: 'admin', // Should be ignored by public registration
    });

    expect(res.status).toBe(201);
    expect(res.body.status).toBe('ok');
    expect(res.body.token).toBeTypeOf('string');
    expect(res.body.user).toMatchObject({
      name: 'Alice Johnson',
      email: 'alice.johnson@example.com',
      role: 'customer',
    });
    expect(res.body.user.passwordHash).toBeUndefined();

    const dbUser = await User.findOne({ email: 'alice.johnson@example.com' }).select('+passwordHash');
    expect(dbUser).not.toBeNull();
    expect(dbUser.passwordHash).not.toBe('Password123!');
  });

  it('rejects duplicate email registration (case-insensitive)', async () => {
    await request(app).post('/api/auth/register').send({
      name: 'Alice',
      email: 'alice@example.com',
      password: 'Password123!',
    });

    const res = await request(app).post('/api/auth/register').send({
      name: 'Alice Duplicate',
      email: 'ALICE@example.com',
      password: 'Password123!',
    });

    expect(res.status).toBe(409);
    expect(res.body.status).toBe('error');
    expect(res.body.message).toMatch(/already registered/i);
  });

  it('logs in an existing user with valid credentials', async () => {
    await request(app).post('/api/auth/register').send({
      name: 'Bob Smith',
      email: 'bob@example.com',
      password: 'Password123!',
    });

    const res = await request(app).post('/api/auth/login').send({
      email: '  BOB@example.com ',
      password: 'Password123!',
    });

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.token).toBeTypeOf('string');
    expect(res.body.user).toMatchObject({
      email: 'bob@example.com',
      role: 'customer',
    });
    expect(res.body.user.passwordHash).toBeUndefined();
  });

  it('rejects login with an incorrect password', async () => {
    await request(app).post('/api/auth/register').send({
      name: 'Bob Smith',
      email: 'bob@example.com',
      password: 'Password123!',
    });

    const res = await request(app).post('/api/auth/login').send({
      email: 'bob@example.com',
      password: 'WrongPassword!',
    });

    expect(res.status).toBe(401);
    expect(res.body).toMatchObject({
      status: 'error',
      message: 'Invalid email or password',
    });
  });

  it('returns current user on GET /api/auth/me with valid JWT', async () => {
    const reg = await request(app).post('/api/auth/register').send({
      name: 'Carol',
      email: 'carol@example.com',
      password: 'Password123!',
    });

    const res = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${reg.body.token}`);

    expect(res.status).toBe(200);
    expect(res.body.user).toMatchObject({
      name: 'Carol',
      email: 'carol@example.com',
      role: 'customer',
    });
    expect(res.body.user.passwordHash).toBeUndefined();
  });

  it('rejects GET /api/auth/me when JWT is missing or invalid', async () => {
    const missingRes = await request(app).get('/api/auth/me');
    expect(missingRes.status).toBe(401);

    const invalidRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', 'Bearer invalid.jwt.token');
    expect(invalidRes.status).toBe(401);
  });
});

describe('Role-Based Authorization Middleware (RBAC)', () => {
  function createRbacTestApp() {
    const testApp = express();
    testApp.get(
      '/staff-only',
      authenticate,
      authorize('staff', 'admin'),
      (req, res) => res.status(200).json({ status: 'ok', role: req.user.role }),
    );
    testApp.use(errorHandler);
    return testApp;
  }

  it('blocks customer from staff/admin-only routes with 403', async () => {
    const rbacApp = createRbacTestApp();
    const reg = await request(app).post('/api/auth/register').send({
      name: 'Customer User',
      email: 'customer@example.com',
      password: 'Password123!',
    });

    const res = await request(rbacApp)
      .get('/staff-only')
      .set('Authorization', `Bearer ${reg.body.token}`);

    expect(res.status).toBe(403);
    expect(res.body.status).toBe('error');
  });

  it('allows authorized staff and admin users to access protected routes', async () => {
    const rbacApp = createRbacTestApp();
    const passwordHash = await bcrypt.hash('StaffPass123!', 10);

    await User.create([
      { name: 'Staff Member', email: 'staff@example.com', passwordHash, role: 'staff' },
      { name: 'Admin User', email: 'admin@example.com', passwordHash, role: 'admin' },
    ]);

    const staffLogin = await request(app).post('/api/auth/login').send({
      email: 'staff@example.com',
      password: 'StaffPass123!',
    });
    const adminLogin = await request(app).post('/api/auth/login').send({
      email: 'admin@example.com',
      password: 'StaffPass123!',
    });

    const staffRes = await request(rbacApp)
      .get('/staff-only')
      .set('Authorization', `Bearer ${staffLogin.body.token}`);
    expect(staffRes.status).toBe(200);
    expect(staffRes.body.role).toBe('staff');

    const adminRes = await request(rbacApp)
      .get('/staff-only')
      .set('Authorization', `Bearer ${adminLogin.body.token}`);
    expect(adminRes.status).toBe(200);
    expect(adminRes.body.role).toBe('admin');
  });
});
