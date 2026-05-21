import { Hono } from 'hono';
import { sql } from 'drizzle-orm';
import type { AppEnv } from '../types';

const app = new Hono<AppEnv>();

app.get('/live', (c) => c.json({ status: 'live' }));

app.get('/ready', async (c) => {
  try {
    await c.var.db.execute(sql`select 1`);
    return c.json({ status: 'ready' });
  } catch (err) {
    return c.json({ status: 'not-ready', error: String(err) }, 503);
  }
});

app.get('/', async (c) => {
  try {
    await c.var.db.execute(sql`select 1`);
    return c.json({ status: 'ok' });
  } catch (err) {
    return c.json({ status: 'degraded', error: String(err) }, 503);
  }
});

export default app;
