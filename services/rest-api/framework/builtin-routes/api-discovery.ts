import { Hono } from 'hono';
import type { AppEnv } from '../types';

export function apiDiscoveryRoutes(rootApp: Hono<AppEnv>) {
  const sub = new Hono<AppEnv>();
  sub.get('/endpoints', (c) => {
    // Hono's `routes` table lists one entry per registered handler, so a
    // route declared with middleware (e.g., `app.post('/x', validator, fn)`)
    // appears multiple times. Discovery describes what callers can hit, so
    // dedupe by method+path.
    const seen = new Set<string>();
    const result: { method: string; path: string }[] = [];
    for (const r of rootApp.routes) {
      if (r.method === 'ALL') continue;
      const key = `${r.method} ${r.path}`;
      if (seen.has(key)) continue;
      seen.add(key);
      result.push({ method: r.method, path: r.path });
    }
    return c.json(result);
  });
  return sub;
}
