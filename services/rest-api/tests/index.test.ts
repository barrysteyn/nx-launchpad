import { describe, it, expect } from 'vitest';
import app from '../src/index';

describe('app composition', () => {
  it('health/live is public and returns 200', async () => {
    const res = await app.request('/api/health/live');
    expect(res.status).toBe(200);
  });

  it('authed routes return 401 without a token', async () => {
    const res = await app.request('/api/resources');
    expect(res.status).toBe(401);
  });
});
