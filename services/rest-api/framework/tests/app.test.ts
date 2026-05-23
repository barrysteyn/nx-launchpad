import { describe, it, expect } from 'vitest';
import app from '@framework/app';

describe('framework/app — composed Hono application', () => {
  describe('built-in routes (mounted by the framework, not from src/api)', () => {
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

  describe('auto-mounted user routes from src/api/', () => {
    it('mounts src/api/resources.ts at /api/resources (authed by default)', async () => {
      const res = await app.request(
        '/api/resources',
        {},
        { ENVIRONMENT: 'staging' } as never,
      );
      expect(res.status).toBe(401);
    });

    it('bypasses auth in development mode (returns non-401)', async () => {
      const res = await app.request(
        '/api/resources',
        {},
        { ENVIRONMENT: 'development' } as never,
      );
      // Auth bypassed; downstream middleware (db) will fail with no real
      // bindings in this test context, but the assertion here proves auth
      // was skipped — the request got past the JWT check.
      expect(res.status).not.toBe(401);
    });
  });

  describe('route registration completeness', () => {
    it('exposes the canonical CRUD set for /api/resources via api-discovery', async () => {
      // Inspect the registered routes directly. The app exposes its routes
      // table as `app.routes` ({ method, path }[]).
      const paths = app.routes.map((r) => `${r.method} ${r.path}`);

      // Built-in routes
      expect(paths).toContain('GET /api/health/live');
      expect(paths).toContain('GET /api/api-discovery/endpoints');

      // Auto-mounted user routes (from src/api/resources.ts via createResourceRouter)
      expect(paths).toContain('POST /api/resources');
      expect(paths).toContain('GET /api/resources');
      expect(paths).toContain('GET /api/resources/:id');
      expect(paths).toContain('PUT /api/resources/:id');
      expect(paths).toContain('DELETE /api/resources/:id');
      expect(paths).toContain('GET /api/resources/metadata');
    });
  });
});
