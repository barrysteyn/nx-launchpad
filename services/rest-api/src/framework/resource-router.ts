import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { eq } from 'drizzle-orm';
import { createInsertSchema, createUpdateSchema } from 'drizzle-zod';
import type { PgTable } from 'drizzle-orm/pg-core';

type EntityWithMeta = PgTable & { __meta: Record<string, Record<string, unknown>> };

type RouterEnv = {
  Variables: { db: any };
};

export function createResourceRouter<T extends EntityWithMeta>(entity: T): Hono<RouterEnv> {
  const app = new Hono<RouterEnv>();
  const insertSchema = createInsertSchema(entity);
  const updateSchema = createUpdateSchema(entity);

  app.post('/', zValidator('json', insertSchema), async (c) => {
    const input = c.req.valid('json');
    const [row] = await c.var.db.insert(entity).values(input).returning();
    return c.json(row, 201);
  });

  app.get('/', async (c) => {
    const rows = await c.var.db.select().from(entity);
    return c.json(rows);
  });

  app.get('/:id', async (c) => {
    const id = c.req.param('id');
    const row = await c.var.db.query[(entity as any)[Symbol.for('drizzle:Name')]].findFirst({
      where: (t: any) => eq(t.id, id),
    });
    if (!row) return c.json({ error: 'Not found' }, 404);
    return c.json(row);
  });

  app.put('/:id', zValidator('json', updateSchema), async (c) => {
    const id = c.req.param('id');
    const input = c.req.valid('json');
    const [row] = await c.var.db
      .update(entity)
      .set(input)
      .where(eq((entity as any).id, id))
      .returning();
    if (!row) return c.json({ error: 'Not found' }, 404);
    return c.json(row);
  });

  app.delete('/:id', async (c) => {
    const id = c.req.param('id');
    const [row] = await c.var.db.delete(entity).where(eq((entity as any).id, id)).returning();
    if (!row) return c.json({ error: 'Not found' }, 404);
    return c.body(null, 204);
  });

  return app;
}
