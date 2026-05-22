import { describe, it, expect } from 'vitest';
import app from '../src/index';

describe('app composition', () => {
  it('health/live is public and returns 200', async () => {
    const res = await app.request('/api/health/live');
    expect(res.status).toBe(200);
  });

  it('authed routes return 401 without a token (non-local env)', async () => {
    const res = await app.request('/api/resources', {}, { ENVIRONMENT: 'staging' } as never);
    expect(res.status).toBe(401);
  });

  it('local env bypasses auth (no 401 even without a token)', async () => {
    const res = await app.request('/api/resources', {}, { ENVIRONMENT: 'local' } as never);
    // Auth was bypassed; the request proceeds past the JWT check.
    // Downstream middleware (db/config) will fail with no real bindings
    // in this test context, but the assertion here only proves auth was skipped.
    expect(res.status).not.toBe(401);
  });
});
