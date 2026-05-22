// Public route with a hand-written Hono sub-app (no createResourceRouter).
// Demonstrates: routeConfig.public bypasses the auth middleware, and you're
// not required to use the CRUD generator — any Hono app is mountable.
//
// Mounts at /api/health-stats. Returns a snapshot of basic worker info.
// No DB access (public routes don't run dbMiddleware) — if you need DB
// here you'd apply dbMiddleware manually on this sub-app.
import { Hono } from 'hono';
import type { RouteConfig } from '@framework/route-config';
import type { AppEnv } from '@api/_types';

export const routeConfig: RouteConfig = {
  public: true,
};

const app = new Hono<AppEnv>();

app.get('/', (c) =>
  c.json({
    service: 'rest-api',
    environment: c.env?.ENVIRONMENT ?? 'unknown',
    timestamp: new Date().toISOString(),
  }),
);

export default app;
