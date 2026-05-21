import { describe, it, expect } from 'vitest';
import health from '../../src/api/health';

describe('health endpoints', () => {
  it('GET /live returns 200 without DB', async () => {
    const res = await health.request('/live');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual({ status: 'live' });
  });
});
