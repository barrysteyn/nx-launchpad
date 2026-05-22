import { describe, it, expect } from 'vitest';
import { Hono } from 'hono';
import { apiDiscoveryRoutes } from '@framework/builtin-routes/api-discovery';

describe('api-discovery', () => {
  it('GET /endpoints returns the route table of the passed-in app', async () => {
    const root = new Hono();
    root.get('/foo', (c) => c.text('ok'));
    root.post('/bar', (c) => c.text('ok'));

    const sub = apiDiscoveryRoutes(root as any);
    const res = await sub.request('/endpoints');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual(
      expect.arrayContaining([
        { method: 'GET', path: '/foo' },
        { method: 'POST', path: '/bar' },
      ]),
    );
  });

  // Regression: Hono's `app.routes` lists one entry per *handler* registered
  // for a method/path, so a route with chained middleware (e.g. a validator)
  // shows up multiple times. Discovery should dedupe by method+path so the
  // returned list reflects what callers can hit, not how the handlers are
  // composed internally.
  it('deduplicates routes that have multiple handlers registered (middleware + handler)', async () => {
    const root = new Hono();
    const fakeValidator = async (_c: any, next: any) => { await next(); };
    root.post('/things', fakeValidator, (c) => c.text('ok'));
    root.put('/things/:id', fakeValidator, (c) => c.text('ok'));
    root.get('/things', (c) => c.text('ok'));

    const sub = apiDiscoveryRoutes(root as any);
    const res = await sub.request('/endpoints');
    const body = (await res.json()) as { method: string; path: string }[];

    const counts = new Map<string, number>();
    for (const r of body) {
      const key = `${r.method} ${r.path}`;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    expect(counts.get('POST /things')).toBe(1);
    expect(counts.get('PUT /things/:id')).toBe(1);
    expect(counts.get('GET /things')).toBe(1);
  });
});
