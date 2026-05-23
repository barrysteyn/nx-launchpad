import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { eq, getTableColumns, getTableName } from 'drizzle-orm';
import { createInsertSchema, createUpdateSchema } from 'drizzle-zod';
import type { PgTable } from 'drizzle-orm/pg-core';

type EntityWithMeta = PgTable & { __meta: Record<string, Record<string, unknown>> };

// Structural type for the parts of a Drizzle column we read when deriving metadata.
// Drizzle's `Column` is heavily generic; this captures just what we need.
type IntrospectedColumn = {
  columnType?: string;
  notNull?: boolean;
  enumValues?: readonly string[];
};

export type FieldMeta = {
  label: string;
  type: 'text' | 'number' | 'boolean' | 'timestamp' | 'enum' | 'jsonb' | 'uuid';
  required: boolean;
  hidden?: boolean;
  updatable?: boolean;
  filterable?: boolean;
  sortable?: boolean;
  enumValues?: string[];
  // Optional nested metadata for JSONB sub-fields. The framework never
  // introspects the JSONB shape at runtime — `fields` is purely an author-
  // supplied annotation that passes verbatim into the metadata response.
  // Sub-fields you don't declare here are absent from the response (even if
  // they exist in actual rows). See README / CLAUDE.md for the contract.
  //
  // Value is `Partial<FieldMeta>` because sub-fields inherit no defaults from
  // the framework — the author declares exactly what clients should see. A
  // bare `{ label: 'Description' }` is a valid sub-field entry.
  fields?: Record<string, Partial<FieldMeta>>;
};

function humanize(name: string): string {
  const spaced = name.replace(/([A-Z])/g, ' $1').replace(/_/g, ' ');
  return spaced.charAt(0).toUpperCase() + spaced.slice(1).trim();
}

function drizzleColumnType(col: IntrospectedColumn): FieldMeta['type'] {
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
    const c = col as IntrospectedColumn;
    const type = drizzleColumnType(c);
    const base: FieldMeta = {
      label: humanize(fieldName),
      type,
      required: c.notNull === true,
    };
    if (type === 'enum') {
      base.enumValues = [...(c.enumValues ?? [])];
    }
    fields[fieldName] = { ...base, ...(overrides[fieldName] ?? {}) } as FieldMeta;
  }

  return {
    name: getTableName(entity),
    fields,
  };
}

// Loose `db` type inside the generic framework: Drizzle's precise `PostgresJsDatabase<TSchema>`
// types reject inserts/updates from generic `T extends PgTable` because the deep insert-shape
// inference can't satisfy the narrow type. Production handlers see the precise `Db` from
// `types.ts` via `AppEnv`; this router operates on any drizzle-compatible client.
type RouterEnv = {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- see comment above
  Variables: { db: any };
};

export function createResourceRouter<T extends EntityWithMeta>(entity: T): Hono<RouterEnv> {
  const app = new Hono<RouterEnv>();
  const insertSchema = createInsertSchema(entity);
  const updateSchema = createUpdateSchema(entity);

  // Drizzle's public `PgTable` base type doesn't expose user-defined columns or
  // the internal name Symbol. Hoist the two unsafe reads here so per-request
  // handlers stay typed and the `as any` escape hatches live in one place.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Drizzle internal: user-defined `id` column not visible through PgTable's generic base
  const idCol = (entity as any).id;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Drizzle internal: Symbol-keyed table name
  const tableName = (entity as any)[Symbol.for('drizzle:Name')] as string;
  const metadata = deriveMetadata(entity);

  app.post('/', zValidator('json', insertSchema), async (c) => {
    const input = c.req.valid('json');
    const [row] = await c.var.db.insert(entity).values(input).returning();
    return c.json(row, 201);
  });

  app.get('/', async (c) => {
    const rows = await c.var.db.select().from(entity);
    return c.json(rows);
  });

  app.get('/metadata', (c) => c.json(metadata));

  app.get('/:id', async (c) => {
    const id = c.req.param('id');
    const row = await c.var.db.query[tableName as keyof typeof c.var.db.query].findFirst({
      // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Drizzle callback exposes user columns dynamically; no narrow type at the generic call site
      where: (t: any) => eq(t.id, id),
    });
    if (!row) return c.json({ error: 'Not found' }, 404);
    return c.json(row);
  });

  app.put('/:id', zValidator('json', updateSchema), async (c) => {
    const id = c.req.param('id');
    const input = c.req.valid('json');
    const [row] = await c.var.db.update(entity).set(input).where(eq(idCol, id)).returning();
    if (!row) return c.json({ error: 'Not found' }, 404);
    return c.json(row);
  });

  app.delete('/:id', async (c) => {
    const id = c.req.param('id');
    const [deleted] = await c.var.db.delete(entity).where(eq(idCol, id)).returning({ id: idCol });
    if (!deleted) return c.json({ error: 'Not found' }, 404);
    return c.body(null, 204);
  });

  return app;
}
