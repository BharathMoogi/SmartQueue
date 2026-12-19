import { describe, it, expect } from 'vitest';
import request from 'supertest';
import app from '../src/app.js';

describe('Health & Error Handling', () => {
  it('GET /api/health returns 200 and service status', async () => {
    const res = await request(app).get('/api/health');

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      status: 'ok',
      service: 'smartqueue-server',
    });
    expect(typeof res.body.database).toBe('string');
    expect(typeof res.body.timestamp).toBe('string');
  });

  it('returns 404 JSON for unknown routes', async () => {
    const res = await request(app).get('/api/unknown-route');

    expect(res.status).toBe(404);
    expect(res.body).toMatchObject({
      status: 'error',
      message: 'Route not found: GET /api/unknown-route',
    });
  });
});
