import { Hono } from 'hono';
import type { AppEnv } from '../../types';

export function apiDiscoveryRoutes(rootApp: Hono<AppEnv>) {
  const sub = new Hono<AppEnv>();
  sub.get('/endpoints', (c) =>
    c.json(
      rootApp.routes
        .filter((r) => r.method !== 'ALL')
        .map((r) => ({ method: r.method, path: r.path })),
    ),
  );
  return sub;
}
