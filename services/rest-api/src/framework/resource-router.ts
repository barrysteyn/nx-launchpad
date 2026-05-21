import { Hono } from 'hono';
import { eq } from 'drizzle-orm';
import { createInsertSchema, createUpdateSchema } from 'drizzle-zod';
import type { PgTable } from 'drizzle-orm/pg-core';

type EntityWithMeta = PgTable & { __meta: Record<string, Record<string, unknown>> };

// `db` can arrive via c.env (execution context / test harness) or c.var (middleware-set).
// In production the db middleware calls c.set('db', ...) which goes to c.var.
// In unit tests app.request(path, init, { db }) puts it in c.env.
type RouterEnv = {
  Bindings: { db: any };
  Variables: { db: any };
};

function getDb(c: { env: any; var: any }): any {
  return (c.var as any).db ?? (c.env as any).db;
}

export function createResourceRouter<T extends EntityWithMeta>(entity: T): Hono<RouterEnv> {
  const app = new Hono<RouterEnv>();
  const insertSchema = createInsertSchema(entity);
  const updateSchema = createUpdateSchema(entity);

  app.post('/', async (c) => {
    const db = getDb(c);
    const body = await c.req.json().catch(() => null);
    const parsed = insertSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: 'Validation failed', issues: parsed.error.format() }, 400);
    }
    const [row] = await db.insert(entity).values(parsed.data).returning();
    return c.json(row, 201);
  });

  app.get('/', async (c) => {
    const db = getDb(c);
    const rows = await db.select().from(entity);
    return c.json(rows);
  });

  app.get('/:id', async (c) => {
    const db = getDb(c);
    const id = c.req.param('id');
    const tableName = (entity as any)[Symbol.for('drizzle:Name')] as string;
    const row = await db.query[tableName].findFirst({
      where: (t: any) => eq(t.id, id),
    });
    if (!row) return c.json({ error: 'Not found' }, 404);
    return c.json(row);
  });

  app.put('/:id', async (c) => {
    const db = getDb(c);
    const id = c.req.param('id');
    const body = await c.req.json().catch(() => null);
    const parsed = updateSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: 'Validation failed', issues: parsed.error.format() }, 400);
    }
    const [row] = await db
      .update(entity)
      .set(parsed.data)
      .where(eq((entity as any).id, id))
      .returning();
    if (!row) return c.json({ error: 'Not found' }, 404);
    return c.json(row);
  });

  app.delete('/:id', async (c) => {
    const db = getDb(c);
    const id = c.req.param('id');
    const [row] = await db.delete(entity).where(eq((entity as any).id, id)).returning();
    if (!row) return c.json({ error: 'Not found' }, 404);
    return c.body(null, 204);
  });

  return app;
}
