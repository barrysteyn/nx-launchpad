import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { eq, getTableColumns, getTableName } from 'drizzle-orm';
import { createInsertSchema, createUpdateSchema } from 'drizzle-zod';
import type { PgTable } from 'drizzle-orm/pg-core';

type EntityWithMeta = PgTable & { __meta: Record<string, Record<string, unknown>> };

type FieldMeta = {
  label: string;
  type: 'text' | 'number' | 'boolean' | 'timestamp' | 'enum' | 'jsonb' | 'uuid';
  required: boolean;
  hidden?: boolean;
  updatable?: boolean;
  filterable?: boolean;
  sortable?: boolean;
  enumValues?: string[];
};

function humanize(name: string): string {
  const spaced = name.replace(/([A-Z])/g, ' $1').replace(/_/g, ' ');
  return spaced.charAt(0).toUpperCase() + spaced.slice(1).trim();
}

function drizzleColumnType(col: any): FieldMeta['type'] {
  const ct: string = col.columnType ?? '';
  if (/UUID/i.test(ct)) return 'uuid';
  if (/Jsonb/i.test(ct)) return 'jsonb';
  if (/Timestamp|Date/i.test(ct)) return 'timestamp';
  if (/Integer|Number|Numeric/i.test(ct)) return 'number';
  if (/Boolean/i.test(ct)) return 'boolean';
  if (col.enumValues) return 'enum';
  return 'text';
}

function deriveMetadata(entity: EntityWithMeta) {
  const columns = getTableColumns(entity);
  const overrides = entity.__meta ?? {};
  const fields: Record<string, FieldMeta> = {};

  for (const [fieldName, col] of Object.entries(columns)) {
    const c = col as any;
    const type = drizzleColumnType(c);
    const base: FieldMeta = {
      label: humanize(fieldName),
      type,
      required: c.notNull === true,
    };
    if (type === 'enum') {
      base.enumValues = c.enumValues ?? [];
    }
    fields[fieldName] = { ...base, ...(overrides[fieldName] ?? {}) } as FieldMeta;
  }

  return {
    name: getTableName(entity),
    fields,
  };
}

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

  app.get('/metadata', (c) => c.json(deriveMetadata(entity)));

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
