import { describe, it, expect, beforeEach } from 'vitest';
import { Hono } from 'hono';
import { defineEntity, text, jsonb, pgEnum } from '../../src/framework/define-entity';
import { createResourceRouter } from '../../src/framework/resource-router';

const widgets = defineEntity({
  table: 'widgets',
  columns: { label: text({ notNull: true }) },
});

// In-memory mock of the Drizzle interface the router uses.
// We're only testing the routing/validation shape — real DB tests live in integration tests.
function mockDb() {
  const rows: any[] = [];
  return {
    rows,
    insert: () => ({
      values: (v: any) => ({
        returning: async () => {
          const row = { id: String(rows.length + 1), ...v };
          rows.push(row);
          return [row];
        },
      }),
    }),
    select: () => ({ from: async () => rows }),
    query: {
      widgets: {
        findFirst: async ({ where }: any) => rows.find((r) => where(r)) ?? null,
      },
    },
    update: () => ({
      set: (patch: any) => ({
        where: () => ({
          returning: async () => {
            return rows.length > 0 ? [{ ...rows[0], ...patch }] : [];
          },
        }),
      }),
    }),
    delete: () => ({
      where: () => ({
        returning: async () => (rows.length > 0 ? [rows.shift()] : []),
      }),
    }),
  };
}

describe('createResourceRouter', () => {
  let app: Hono;
  let db: ReturnType<typeof mockDb>;

  beforeEach(() => {
    db = mockDb();
    // Wrap createResourceRouter in a fixture app whose first middleware sets c.var.db.
    // This mirrors how Task 13's dbMiddleware will populate c.var.db in production.
    const fixture = new Hono();
    fixture.use(async (c, next) => {
      c.set('db', db);
      await next();
    });
    fixture.route('/', createResourceRouter(widgets));
    app = fixture;
  });

  const call = (path: string, init?: RequestInit) =>
    app.request(path, init);

  it('POST / creates a row and returns 201', async () => {
    const res = await call('/', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ label: 'hello' }),
    });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.label).toBe('hello');
  });

  it('POST / rejects invalid payload with 400', async () => {
    const res = await call('/', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({}),  // missing required `label`
    });
    expect(res.status).toBe(400);
  });

  it('GET / returns all rows', async () => {
    await call('/', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ label: 'a' }) });
    const res = await call('/');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(Array.isArray(body)).toBe(true);
  });
});

const widgetsWithMeta = defineEntity({
  table: 'widgets_with_meta',
  columns: {
    label: text({ notNull: true }),
    status: pgEnum('widget_status', ['ACTIVE', 'ARCHIVED'])({ notNull: true }),
    extra: jsonb<{ k: string }>({ notNull: true }),
  },
  meta: {
    label: { filterable: true, sortable: true },
  },
});

describe('GET /metadata', () => {
  let metaApp: Hono;

  beforeEach(() => {
    metaApp = new Hono();
    metaApp.use(async (c, next) => {
      c.set('db', mockDb());
      await next();
    });
    metaApp.route('/', createResourceRouter(widgetsWithMeta));
  });

  it('returns { name, fields } derived from columns + sparse meta', async () => {
    const res = await metaApp.request('/metadata');
    expect(res.status).toBe(200);
    const body = await res.json();

    expect(body.name).toBe('widgets_with_meta');

    expect(body.fields.label).toMatchObject({
      label: 'Label',
      type: 'text',
      required: true,
      filterable: true,
      sortable: true,
    });
    expect(body.fields.status).toMatchObject({
      type: 'enum',
      enumValues: ['ACTIVE', 'ARCHIVED'],
      required: true,
    });
    expect(body.fields.extra).toMatchObject({
      type: 'jsonb',
      required: true,
    });

    // baseColumns surfaced
    expect(body.fields.id).toBeDefined();
    expect(body.fields.createdAt).toBeDefined();
    expect(body.fields.modifiedAt).toBeDefined();
  });
});
