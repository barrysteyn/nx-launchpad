import { describe, it, expect } from 'vitest';
import { Hono } from 'hono';
import { classifyRoute, filterCrud, shouldKeepRoute } from '@framework/route-filter';

describe('classifyRoute', () => {
  it.each([
    { method: 'POST',   path: '/',         expected: 'create' },
    { method: 'GET',    path: '/',         expected: 'list' },
    { method: 'GET',    path: '/:id',      expected: 'read' },
    { method: 'PUT',    path: '/:id',      expected: 'update' },
    { method: 'DELETE', path: '/:id',      expected: 'delete' },
    { method: 'GET',    path: '/metadata', expected: 'metadata' },
  ])('classifies canonical $method $path as $expected', ({ method, path, expected }) => {
    expect(classifyRoute({ method, path })).toBe(expected);
  });

  it.each([
    { method: 'POST', path: '/:id/publish' },     // sub-action on a row
    { method: 'GET',  path: '/search' },          // ad-hoc query
    { method: 'POST', path: '/bulk-import' },     // batch action
    { method: 'GET',  path: '/:id/related' },     // nested read
    { method: 'PATCH', path: '/:id' },            // non-canonical method on /:id
    { method: 'OPTIONS', path: '/' },             // CORS preflight
  ])('classifies non-canonical $method $path as custom', ({ method, path }) => {
    expect(classifyRoute({ method, path })).toBe('custom');
  });
});

describe('shouldKeepRoute', () => {
  describe('when defaultCRUD is undefined', () => {
    it('keeps every CRUD route', () => {
      expect(shouldKeepRoute({ method: 'POST',   path: '/' },    undefined)).toBe(true);
      expect(shouldKeepRoute({ method: 'GET',    path: '/' },    undefined)).toBe(true);
      expect(shouldKeepRoute({ method: 'GET',    path: '/:id' }, undefined)).toBe(true);
      expect(shouldKeepRoute({ method: 'PUT',    path: '/:id' }, undefined)).toBe(true);
      expect(shouldKeepRoute({ method: 'DELETE', path: '/:id' }, undefined)).toBe(true);
    });

    it('keeps custom routes', () => {
      expect(shouldKeepRoute({ method: 'POST', path: '/:id/publish' }, undefined)).toBe(true);
    });

    it('keeps /metadata', () => {
      expect(shouldKeepRoute({ method: 'GET', path: '/metadata' }, undefined)).toBe(true);
    });
  });

  describe('when defaultCRUD is set', () => {
    it('keeps only the listed CRUD operations', () => {
      const allowed = ['list', 'read'] as const;
      expect(shouldKeepRoute({ method: 'GET',    path: '/' },    allowed)).toBe(true);   // list
      expect(shouldKeepRoute({ method: 'GET',    path: '/:id' }, allowed)).toBe(true);   // read
      expect(shouldKeepRoute({ method: 'POST',   path: '/' },    allowed)).toBe(false);  // create
      expect(shouldKeepRoute({ method: 'PUT',    path: '/:id' }, allowed)).toBe(false);  // update
      expect(shouldKeepRoute({ method: 'DELETE', path: '/:id' }, allowed)).toBe(false);  // delete
    });

    it('always keeps /metadata regardless of defaultCRUD', () => {
      expect(shouldKeepRoute({ method: 'GET', path: '/metadata' }, [])).toBe(true);
      expect(shouldKeepRoute({ method: 'GET', path: '/metadata' }, ['list'])).toBe(true);
      expect(shouldKeepRoute({ method: 'GET', path: '/metadata' }, ['create', 'update'])).toBe(true);
    });

    it('always keeps custom routes regardless of defaultCRUD', () => {
      expect(shouldKeepRoute({ method: 'POST', path: '/:id/publish' }, [])).toBe(true);
      expect(shouldKeepRoute({ method: 'GET',  path: '/search' },      ['list'])).toBe(true);
    });

    it('treats an empty defaultCRUD array as "no CRUD methods allowed"', () => {
      // Empty array → no canonical CRUD operations allowed.
      // /metadata and custom routes still pass through.
      expect(shouldKeepRoute({ method: 'POST',   path: '/' },         [])).toBe(false);
      expect(shouldKeepRoute({ method: 'GET',    path: '/' },         [])).toBe(false);
      expect(shouldKeepRoute({ method: 'GET',    path: '/metadata' }, [])).toBe(true);
      expect(shouldKeepRoute({ method: 'POST',   path: '/:id/publish' }, [])).toBe(true);
    });
  });
});

describe('filterCrud', () => {
  /** Helper: build a Hono sub-app with the standard CRUD shape + a custom route. */
  function buildFullRouter() {
    const app = new Hono();
    app.post('/',              (c) => c.text('create'));
    app.get('/',               (c) => c.text('list'));
    app.get('/:id',            (c) => c.text('read'));
    app.put('/:id',            (c) => c.text('update'));
    app.delete('/:id',         (c) => c.text('delete'));
    app.get('/metadata',       (c) => c.text('metadata'));
    app.post('/:id/publish',   (c) => c.text('custom'));
    return app;
  }

  /** Helper: extract method+path strings from a Hono router's route table. */
  function pathsOf(app: Hono): string[] {
    return app.routes
      .filter((r) => r.method !== 'ALL')
      .map((r) => `${r.method} ${r.path}`);
  }

  it('returns the same router when defaultCRUD is undefined', () => {
    const input = buildFullRouter();
    const result = filterCrud(input, undefined);
    expect(result).toBe(input);
  });

  it('keeps only the listed CRUD ops + /metadata + custom routes', () => {
    const input = buildFullRouter();
    const result = filterCrud(input, ['list', 'read']);
    const paths = pathsOf(result);

    // Allowed CRUD
    expect(paths).toContain('GET /');         // list
    expect(paths).toContain('GET /:id');      // read

    // Disallowed CRUD
    expect(paths).not.toContain('POST /');    // create
    expect(paths).not.toContain('PUT /:id');  // update
    expect(paths).not.toContain('DELETE /:id'); // delete

    // Always-preserved
    expect(paths).toContain('GET /metadata');
    expect(paths).toContain('POST /:id/publish');
  });

  it('drops all canonical CRUD when defaultCRUD is empty, keeps metadata + custom', () => {
    const result = filterCrud(buildFullRouter(), []);
    const paths = pathsOf(result);
    expect(paths).toEqual(
      expect.arrayContaining(['GET /metadata', 'POST /:id/publish']),
    );
    expect(paths).not.toContain('POST /');
    expect(paths).not.toContain('GET /');
    expect(paths).not.toContain('GET /:id');
    expect(paths).not.toContain('PUT /:id');
    expect(paths).not.toContain('DELETE /:id');
  });

  it('returns a NEW Hono instance (does not mutate the input)', () => {
    const input = buildFullRouter();
    const inputPathsBefore = pathsOf(input);
    const result = filterCrud(input, ['list']);
    expect(result).not.toBe(input);
    expect(pathsOf(input)).toEqual(inputPathsBefore); // input unchanged
  });

  it('produces handlers that are still callable', async () => {
    const input = new Hono();
    input.get('/',          (c) => c.json({ which: 'list' }));
    input.post('/',         (c) => c.json({ which: 'create' }));
    input.get('/metadata',  (c) => c.json({ which: 'metadata' }));

    const filtered = filterCrud(input, ['list']);

    // list survives — should respond 200
    const listRes = await filtered.request('/');
    expect(listRes.status).toBe(200);
    expect(await listRes.json()).toEqual({ which: 'list' });

    // metadata always survives
    const metaRes = await filtered.request('/metadata');
    expect(metaRes.status).toBe(200);
    expect(await metaRes.json()).toEqual({ which: 'metadata' });

    // create was dropped — should 404
    const createRes = await filtered.request('/', { method: 'POST' });
    expect(createRes.status).toBe(404);
  });
});
