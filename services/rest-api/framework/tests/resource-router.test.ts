import { describe, it, expect, beforeEach } from 'vitest';
import { Hono } from 'hono';
import { defineEntity, text, jsonb, pgEnum } from '@framework/define-entity';
import { createResourceRouter } from '@framework/resource-router';

// Hono fixture env — sets `c.var.db` to the mock. The mock's exact shape
// doesn't matter to the router (it uses `c.var.db` via `any`), so we widen to
// `unknown` to keep the test file's `c.set('db', ...)` type-clean across
// different mock shapes.
type TestEnv = { Variables: { db: unknown } };

// Test JSON body helper — `Response#json()` returns `Promise<unknown>`, which
// makes every `body.foo.bar` assertion a TS error. Tests verify shape via
// vitest assertions, not via static types, so we type the helper return as
// `any` once and the call sites stay clean.
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- see comment above
const j = (res: Response): Promise<any> => res.json();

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
  let app: Hono<TestEnv>;
  let db: ReturnType<typeof mockDb>;

  beforeEach(() => {
    db = mockDb();
    // Wrap createResourceRouter in a fixture app whose first middleware sets c.var.db.
    // This mirrors how Task 13's dbMiddleware will populate c.var.db in production.
    const fixture = new Hono<TestEnv>();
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
    const body = await j(res);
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
    const body = await j(res);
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
  let metaApp: Hono<TestEnv>;

  beforeEach(() => {
    metaApp = new Hono<TestEnv>();
    metaApp.use(async (c, next) => {
      c.set('db', mockDb());
      await next();
    });
    metaApp.route('/', createResourceRouter(widgetsWithMeta));
  });

  it('returns { name, fields } derived from columns + sparse meta', async () => {
    const res = await metaApp.request('/metadata');
    expect(res.status).toBe(200);
    const body = await j(res);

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

  // JSONB sub-field metadata (Option B).
  // Convention: `meta.<jsonb-col>.fields = { <subkey>: <override> }` passes through
  // verbatim into the metadata response. The framework does not introspect the
  // JSONB TS shape at runtime — anything declared shows up, anything omitted is
  // simply absent from the response.
  describe('JSONB sub-field metadata (Option B)', () => {
    it('passes meta.<jsonb>.fields through to the response', async () => {
      const products = defineEntity({
        table: 'products_jsonb_full',
        columns: {
          data: jsonb<{ description: string; tags: string[]; warrantyMonths: number }>({ notNull: true }),
        },
        meta: {
          data: {
            label: 'Product data',
            fields: {
              description:    { label: 'Description',         type: 'text' },
              tags:           { label: 'Tags',                type: 'jsonb' },
              warrantyMonths: { label: 'Warranty (months)',   type: 'number', sortable: true },
            },
          },
        },
      });
      const app = new Hono<TestEnv>();
      app.use(async (c, next) => { c.set('db', mockDb()); await next(); });
      app.route('/', createResourceRouter(products));

      const body = await j(await app.request('/metadata'));
      expect(body.fields.data).toMatchObject({
        label: 'Product data',
        type: 'jsonb',
        required: true,
        fields: {
          description:    { label: 'Description',       type: 'text' },
          tags:           { label: 'Tags',              type: 'jsonb' },
          warrantyMonths: { label: 'Warranty (months)', type: 'number', sortable: true },
        },
      });
    });

    it('omits the `fields` key entirely when no sub-field meta is declared (backwards-compat)', async () => {
      const products = defineEntity({
        table: 'products_jsonb_none',
        columns: {
          data: jsonb<{ description: string }>({ notNull: true }),
        },
        // No meta.data at all.
      });
      const app = new Hono<TestEnv>();
      app.use(async (c, next) => { c.set('db', mockDb()); await next(); });
      app.route('/', createResourceRouter(products));

      const body = await j(await app.request('/metadata'));
      expect(body.fields.data).toMatchObject({ type: 'jsonb', required: true });
      expect(body.fields.data.fields).toBeUndefined();
    });

    it('includes only the sub-fields the author declared (partial coverage)', async () => {
      const products = defineEntity({
        table: 'products_jsonb_partial',
        columns: {
          data: jsonb<{ description: string; tags: string[]; warrantyMonths: number }>({ notNull: true }),
        },
        meta: {
          data: {
            fields: {
              description: { label: 'Description', type: 'text' },
              // tags + warrantyMonths intentionally omitted
            },
          },
        },
      });
      const app = new Hono<TestEnv>();
      app.use(async (c, next) => { c.set('db', mockDb()); await next(); });
      app.route('/', createResourceRouter(products));

      const body = await j(await app.request('/metadata'));
      expect(body.fields.data.fields).toEqual({
        description: { label: 'Description', type: 'text' },
      });
      expect(body.fields.data.fields.tags).toBeUndefined();
      expect(body.fields.data.fields.warrantyMonths).toBeUndefined();
    });

    it('passes through sub-fields not present in the TS shape (no validation)', async () => {
      // The framework intentionally does not validate that declared sub-fields
      // exist in the TS jsonb<T> shape. This documents that behaviour: a
      // schema author can declare `legacyField` even though `T` doesn't have
      // it, and the metadata response will include it as written.
      const products = defineEntity({
        table: 'products_jsonb_unvalidated',
        columns: {
          data: jsonb<{ description: string }>({ notNull: true }),
        },
        meta: {
          data: {
            fields: {
              description: { label: 'Description', type: 'text' },
              legacyField: { label: 'Legacy', type: 'text' },
            },
          },
        },
      });
      const app = new Hono<TestEnv>();
      app.use(async (c, next) => { c.set('db', mockDb()); await next(); });
      app.route('/', createResourceRouter(products));

      const body = await j(await app.request('/metadata'));
      expect(body.fields.data.fields.legacyField).toEqual({ label: 'Legacy', type: 'text' });
    });
  });
});
