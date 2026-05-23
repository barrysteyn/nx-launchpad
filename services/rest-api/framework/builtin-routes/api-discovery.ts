import { Hono } from 'hono';
import type { AppEnv } from '../types';

export function apiDiscoveryRoutes(rootApp: Hono<AppEnv>) {
  const sub = new Hono<AppEnv>();
  // Lazy memoization — `apiDiscoveryRoutes(app)` is called during composition
  // *before* user routes are auto-mounted on `app`, so we can't compute this
  // eagerly. By the time the first request lands, all routes are finalized
  // (module load is synchronous), so caching at first hit is safe.
  let cached: { method: string; path: string }[] | null = null;
  sub.get('/endpoints', (c) => {
    if (!cached) {
      // Hono's `routes` table lists one entry per registered handler, so a
      // route declared with middleware (e.g., `app.post('/x', validator, fn)`)
      // appears multiple times. Dedupe by method+path so discovery describes
      // what callers can hit, not how the handlers are composed.
      const seen = new Set<string>();
      const result: { method: string; path: string }[] = [];
      for (const r of rootApp.routes) {
        if (r.method === 'ALL') continue;
        const key = `${r.method} ${r.path}`;
        if (seen.has(key)) continue;
        seen.add(key);
        result.push({ method: r.method, path: r.path });
      }
      cached = result;
    }
    return c.json(cached);
  });
  return sub;
}
