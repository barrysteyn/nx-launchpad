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
});
