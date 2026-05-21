import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { jwtMiddleware } from 'libs/auth-node';
import { sql } from 'drizzle-orm';
import { dbMiddleware } from './middleware/db';
import { configMiddleware } from './middleware/config';
import resources from './api/resources';
import { apiDiscoveryRoutes } from './api/api-discovery';
import type { AppEnv } from './types';

const app = new Hono<AppEnv>();

app.use('*', cors());

// Public group — no auth.
// /live is process-only (no DB middleware);
// /ready and / use the db middleware locally so they can ping Postgres.
const health = new Hono<AppEnv>();
health.get('/live', (c) => c.json({ status: 'live' }));
health.use('/ready', dbMiddleware);
health.use('/', dbMiddleware);
health.get('/ready', async (c) => {
  try {
    await c.var.db.execute(sql`select 1`);
    return c.json({ status: 'ready' });
  } catch (err) {
    return c.json({ status: 'not-ready', error: String(err) }, 503);
  }
});
health.get('/', async (c) => {
  try {
    await c.var.db.execute(sql`select 1`);
    return c.json({ status: 'ok' });
  } catch (err) {
    return c.json({ status: 'degraded', error: String(err) }, 503);
  }
});
app.route('/api/health', health);

// Authed group — JWT required.
const authed = new Hono<AppEnv>();
authed.use(jwtMiddleware((c) => c.env.AUTH_BASE_URL));
authed.use(configMiddleware);
authed.use(dbMiddleware);

authed.route('/resources', resources);
authed.route('/api-discovery', apiDiscoveryRoutes(app));

app.route('/api', authed);

export default app;
