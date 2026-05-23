import { describe, it, expect } from 'vitest';
import app from '@framework/app';

// Framework-level integration: the composed app correctly mounts the
// framework's own built-in routes. Asserts that would still hold with
// `src/api/` empty — service-specific mount tests live in
// `services/rest-api/tests/app.test.ts`.
describe('framework/app — built-in route composition', () => {
  it('mounts /api/health/live on the public group (no auth, no DB)', async () => {
    const res = await app.request('/api/health/live');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual({ status: 'live' });
  });

  it('mounts /api/api-discovery/endpoints under the authed group', async () => {
    const res = await app.request(
      '/api/api-discovery/endpoints',
      {},
      { ENVIRONMENT: 'staging' } as never,
    );
    // authed group → no token → 401
    expect(res.status).toBe(401);
  });
});
