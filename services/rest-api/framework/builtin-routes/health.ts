import type { Context } from 'hono';
import { Hono } from 'hono';
import { sql } from 'drizzle-orm';
import { dbMiddleware } from '../middleware/db';
import type { AppEnv } from '../types';

// Built-in public health routes — mounted by framework/app.ts at /api/health
// without auth. /ready and / need DB access (to ping Postgres), so the
// sub-app applies dbMiddleware to those paths itself — making this file
// self-contained regardless of the parent's middleware stack.
const app = new Hono<AppEnv>();

async function pingDb(c: Context<AppEnv>, okLabel: string, failLabel: string) {
  try {
    await c.var.db.execute(sql`select 1`);
    return c.json({ status: okLabel });
  } catch (err) {
    return c.json({ status: failLabel, error: String(err) }, 503);
  }
}

app.get('/live', (c) => c.json({ status: 'live' }));

app.use('/ready', dbMiddleware);
app.use('/', dbMiddleware);

app.get('/ready', (c) => pingDb(c, 'ready', 'not-ready'));
app.get('/', (c) => pingDb(c, 'ok', 'degraded'));

export default app;
