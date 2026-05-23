import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { Hono } from 'hono';
import { authMiddleware } from '@framework/middleware/auth';

describe('authMiddleware', () => {
  let warnSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    // Silence (and observe) the per-request `console.warn` from the bypass.
    warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    warnSpy.mockRestore();
  });

  describe('when ENVIRONMENT=development', () => {
    it('bypasses JWT verification and sets c.var.user to the stub', async () => {
      const app = new Hono();
      app.use(authMiddleware);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any -- test fixture: read framework-set user
      app.get('/me', (c) => c.json({ user: (c as any).var.user }));

      const res = await app.request('/me', {}, { ENVIRONMENT: 'development' } as never);

      expect(res.status).toBe(200);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any -- test JSON body; shape is asserted below
      const body = (await res.json()) as any;
      expect(body.user).toEqual({
        id: 'local-dev-user',
        email: 'dev@local',
      });
    });

    it('runs without requiring an Authorization header', async () => {
      const app = new Hono();
      app.use(authMiddleware);
      app.get('/', (c) => c.text('ok'));

      // No Authorization header — would 401 in non-development; should pass here.
      const res = await app.request('/', {}, { ENVIRONMENT: 'development' } as never);
      expect(res.status).toBe(200);
    });

    it('logs a warning on every bypassed request', async () => {
      const app = new Hono();
      app.use(authMiddleware);
      app.get('/', (c) => c.text('ok'));

      await app.request('/', {}, { ENVIRONMENT: 'development' } as never);
      await app.request('/', {}, { ENVIRONMENT: 'development' } as never);

      expect(warnSpy).toHaveBeenCalledTimes(2);
      expect(warnSpy).toHaveBeenCalledWith(
        expect.stringMatching(/Auth bypassed/),
      );
    });
  });

  describe('when ENVIRONMENT is staging/production (non-development)', () => {
    it('returns 401 when no Authorization header is present', async () => {
      const app = new Hono();
      app.use(authMiddleware);
      app.get('/', (c) => c.text('ok'));

      const res = await app.request('/', {}, { ENVIRONMENT: 'staging' } as never);
      expect(res.status).toBe(401);
    });

    it('returns 401 when Authorization header is not a Bearer token', async () => {
      const app = new Hono();
      app.use(authMiddleware);
      app.get('/', (c) => c.text('ok'));

      const res = await app.request(
        '/',
        { headers: { Authorization: 'Basic abc123' } },
        { ENVIRONMENT: 'staging', AUTH_BASE_URL: 'https://auth.example.com' } as never,
      );
      expect(res.status).toBe(401);
    });

    it('does NOT log the bypass warning', async () => {
      const app = new Hono();
      app.use(authMiddleware);
      app.get('/', (c) => c.text('ok'));

      await app.request('/', {}, { ENVIRONMENT: 'staging' } as never);

      expect(warnSpy).not.toHaveBeenCalled();
    });
  });

  describe('when c.env is missing (defensive)', () => {
    it('falls through to JWT verification path (does NOT bypass)', async () => {
      const app = new Hono();
      app.use(authMiddleware);
      app.get('/', (c) => c.text('ok'));

      // No env passed at all → c.env?.ENVIRONMENT is undefined → not development.
      const res = await app.request('/');
      // Without a Bearer header in non-development mode, jwtMiddleware returns 401.
      expect(res.status).toBe(401);
      expect(warnSpy).not.toHaveBeenCalled();
    });
  });
});
