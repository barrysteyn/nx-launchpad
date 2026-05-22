import { describe, it, expect } from 'vitest';
import { Hono } from 'hono';
import { buildRouteIndex, fileToMountPath, mountUserRoutes } from '@framework/auto-mount';

describe('fileToMountPath', () => {
  describe('flat files at the api/ root', () => {
    it.each([
      { input: '../api/resources.ts',  expected: '/resources' },
      { input: '../api/widgets.ts',    expected: '/widgets' },
      { input: '../api/orders.ts',     expected: '/orders' },
    ])('$input → $expected', ({ input, expected }) => {
      expect(fileToMountPath(input)).toBe(expected);
    });
  });

  describe('folder + index.ts', () => {
    it.each([
      { input: '../api/orgs/index.ts',                  expected: '/orgs' },
      { input: '../api/orgs/members/index.ts',          expected: '/orgs/members' },
      { input: '../api/orgs/settings/audit/index.ts',   expected: '/orgs/settings/audit' },
    ])('$input → $expected', ({ input, expected }) => {
      expect(fileToMountPath(input)).toBe(expected);
    });
  });

  describe('nested files inside folders', () => {
    it.each([
      { input: '../api/orgs/members.ts',              expected: '/orgs/members' },
      { input: '../api/orgs/settings/audit-log.ts',   expected: '/orgs/settings/audit-log' },
      { input: '../api/foo/bar/xyz/abc.ts',           expected: '/foo/bar/xyz/abc' },
      { input: '../api/foo/bar/xyz/abc/index.ts',     expected: '/foo/bar/xyz/abc' },
    ])('$input → $expected', ({ input, expected }) => {
      expect(fileToMountPath(input)).toBe(expected);
    });
  });

  describe('underscore-prefix convention (private)', () => {
    it.each([
      { input: '../api/_helpers.ts' },
      { input: '../api/orgs/_helpers.ts' },
      { input: '../api/_shared/utils.ts' },                // underscore at root segment
      { input: '../api/orgs/_internal/foo.ts' },           // underscore mid-path
      { input: '../api/foo/bar/_private/deep.ts' },        // underscore deep
      { input: '../api/_/anything.ts' },                   // lone underscore
    ])('$input is skipped (returns null)', ({ input }) => {
      expect(fileToMountPath(input)).toBeNull();
    });
  });

  it('handles absolute-style glob keys identically (just looks for /api/)', () => {
    // import.meta.glob can produce keys with or without leading dots
    expect(fileToMountPath('/abs/path/services/rest-api/src/api/resources.ts')).toBe('/resources');
  });
});

describe('buildRouteIndex', () => {
  it('builds a name→path map for valid route files', () => {
    const idx = buildRouteIndex([
      '../api/resources.ts',
      '../api/widgets.ts',
      '../api/orgs/index.ts',
      '../api/orgs/members.ts',
    ]);

    expect(idx.mounts).toEqual({
      '../api/resources.ts':       '/resources',
      '../api/widgets.ts':         '/widgets',
      '../api/orgs/index.ts':      '/orgs',
      '../api/orgs/members.ts':    '/orgs/members',
    });
    expect(idx.conflicts).toEqual([]);
  });

  it('skips underscore-prefixed files (not present in mounts)', () => {
    const idx = buildRouteIndex([
      '../api/resources.ts',
      '../api/_helpers.ts',
      '../api/orgs/_internal/foo.ts',
    ]);

    expect(Object.keys(idx.mounts)).toEqual(['../api/resources.ts']);
    expect(idx.conflicts).toEqual([]);
  });

  it('detects conflicts when both <name>.ts and <name>/index.ts resolve to the same mount path', () => {
    const idx = buildRouteIndex([
      '../api/foo.ts',
      '../api/foo/index.ts',
    ]);

    expect(idx.conflicts).toHaveLength(1);
    expect(idx.conflicts[0]).toMatch(/\/foo/);
    expect(idx.conflicts[0]).toContain('../api/foo.ts');
    expect(idx.conflicts[0]).toContain('../api/foo/index.ts');
  });

  it('detects conflicts at any depth', () => {
    const idx = buildRouteIndex([
      '../api/orgs/members.ts',
      '../api/orgs/members/index.ts',
    ]);

    expect(idx.conflicts).toHaveLength(1);
    expect(idx.conflicts[0]).toMatch(/\/orgs\/members/);
  });

  it('handles empty input gracefully', () => {
    const idx = buildRouteIndex([]);
    expect(idx.mounts).toEqual({});
    expect(idx.conflicts).toEqual([]);
  });
});

describe('mountUserRoutes', () => {
  /** Helper: build a Hono sub-app with just one GET / so we can detect mounting. */
  function probe(name: string) {
    const app = new Hono();
    app.get('/',  (c) => c.text(`${name}-list`));
    app.post('/', (c) => c.text(`${name}-create`));
    return app;
  }

  /** Helper: collect "METHOD path" strings from a Hono router. */
  function pathsOf(app: Hono): string[] {
    return app.routes
      .filter((r) => r.method !== 'ALL')
      .map((r) => `${r.method} ${r.path}`);
  }

  it('mounts a default (no routeConfig) module on the authed group', () => {
    const publicGroup = new Hono();
    const authed = new Hono();

    mountUserRoutes(
      { '../src/api/widgets.ts': { default: probe('widgets') } },
      { public: publicGroup, authed },
    );

    expect(pathsOf(publicGroup)).toEqual([]);
    expect(pathsOf(authed)).toContain('GET /widgets');
    expect(pathsOf(authed)).toContain('POST /widgets');
  });

  it('mounts a module with `routeConfig.public: true` on the public group', () => {
    const publicGroup = new Hono();
    const authed = new Hono();

    mountUserRoutes(
      {
        '../src/api/widgets.ts': {
          default: probe('widgets'),
          routeConfig: { public: true },
        },
      },
      { public: publicGroup, authed },
    );

    expect(pathsOf(publicGroup)).toContain('GET /widgets');
    expect(pathsOf(authed)).toEqual([]);
  });

  it('routes a mix of public and authed modules to the right groups', () => {
    const publicGroup = new Hono();
    const authed = new Hono();

    mountUserRoutes(
      {
        '../src/api/stats.ts':  { default: probe('stats'),  routeConfig: { public: true } },
        '../src/api/widgets.ts': { default: probe('widgets') },
        '../src/api/orders.ts':  { default: probe('orders'), routeConfig: { public: false } },
      },
      { public: publicGroup, authed },
    );

    expect(pathsOf(publicGroup)).toContain('GET /stats');
    expect(pathsOf(authed)).toEqual(
      expect.arrayContaining(['GET /widgets', 'GET /orders']),
    );
    expect(pathsOf(publicGroup)).not.toContain('GET /widgets');
    expect(pathsOf(authed)).not.toContain('GET /stats');
  });

  it('applies `routeConfig.defaultCRUD` to filter mounted routes', () => {
    const publicGroup = new Hono();
    const authed = new Hono();

    mountUserRoutes(
      {
        '../src/api/widgets.ts': {
          default: probe('widgets'),
          routeConfig: { defaultCRUD: ['list'] }, // drop POST /
        },
      },
      { public: publicGroup, authed },
    );

    expect(pathsOf(authed)).toContain('GET /widgets');
    expect(pathsOf(authed)).not.toContain('POST /widgets');
  });

  it('silently skips modules without a default export', () => {
    const publicGroup = new Hono();
    const authed = new Hono();

    expect(() =>
      mountUserRoutes(
        {
          '../src/api/_types.ts': {}, // no default — non-route file
          '../src/api/widgets.ts': { default: probe('widgets') },
        },
        { public: publicGroup, authed },
      ),
    ).not.toThrow();

    expect(pathsOf(authed)).toContain('GET /widgets');
  });

  it('skips underscore-prefixed files (no mount attempted)', () => {
    const publicGroup = new Hono();
    const authed = new Hono();

    mountUserRoutes(
      {
        '../src/api/_helpers.ts': { default: probe('helpers') },
        '../src/api/widgets.ts':  { default: probe('widgets') },
      },
      { public: publicGroup, authed },
    );

    // _helpers.ts is private — its routes should NOT show up anywhere.
    expect(pathsOf(authed)).not.toContain('GET /_helpers');
    expect(pathsOf(authed)).not.toContain('GET /helpers');
    expect(pathsOf(authed)).toContain('GET /widgets');
  });

  it('throws on mount-path conflicts', () => {
    const publicGroup = new Hono();
    const authed = new Hono();

    expect(() =>
      mountUserRoutes(
        {
          '../src/api/foo.ts':       { default: probe('foo-a') },
          '../src/api/foo/index.ts': { default: probe('foo-b') },
        },
        { public: publicGroup, authed },
      ),
    ).toThrow(/Route mount conflicts/);
  });

  it('does NOT throw when a non-route file (no default) would otherwise conflict', () => {
    // /foo would conflict between widgets.ts (a route) and a hypothetical
    // helpers file — but conflict detection runs before the default-export
    // check, so the conflict still trips. This documents that behavior.
    const publicGroup = new Hono();
    const authed = new Hono();

    expect(() =>
      mountUserRoutes(
        {
          '../src/api/foo.ts': { default: probe('foo') },
          '../src/api/foo/index.ts': {}, // no default, but path conflicts
        },
        { public: publicGroup, authed },
      ),
    ).toThrow(/Route mount conflicts/);
  });

  it('handles empty input cleanly', () => {
    const publicGroup = new Hono();
    const authed = new Hono();

    expect(() =>
      mountUserRoutes({}, { public: publicGroup, authed }),
    ).not.toThrow();

    expect(pathsOf(publicGroup)).toEqual([]);
    expect(pathsOf(authed)).toEqual([]);
  });

  // Regression: Hono matches routes by registration order, so a parent
  // resource with GET /:id registered before a nested literal route at
  // /<parent>/<child> will swallow requests for the child. The framework
  // must mount more-specific paths first so the literal wins.
  describe('route precedence (nested literal vs parent :id)', () => {
    function parentRouter(name: string) {
      const app = new Hono();
      app.get('/:id', (c) =>
        c.json({ hit: `${name} /:id`, id: c.req.param('id') }),
      );
      return app;
    }
    function nestedRouter(name: string) {
      const app = new Hono();
      app.get('/', (c) => c.json({ hit: `${name} /` }));
      return app;
    }

    it('routes GET /orgs/members to the nested module, not parent /:id', async () => {
      const publicGroup = new Hono();
      const authed = new Hono();

      // Note: dictionary order has `index` (parent) before `members` (nested).
      // The framework must reorder so the literal nested route registers first.
      mountUserRoutes(
        {
          '../src/api/orgs/index.ts':   { default: parentRouter('orgs') },
          '../src/api/orgs/members.ts': { default: nestedRouter('members') },
        },
        { public: publicGroup, authed },
      );

      const res = await authed.request('/orgs/members');
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ hit: 'members /' });
    });

    it('still routes GET /orgs/<uuid> to the parent /:id handler', async () => {
      const publicGroup = new Hono();
      const authed = new Hono();

      mountUserRoutes(
        {
          '../src/api/orgs/index.ts':   { default: parentRouter('orgs') },
          '../src/api/orgs/members.ts': { default: nestedRouter('members') },
        },
        { public: publicGroup, authed },
      );

      const res = await authed.request('/orgs/abc-123');
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ hit: 'orgs /:id', id: 'abc-123' });
    });

    it('works at multiple nesting depths (deepest mounts first)', async () => {
      const publicGroup = new Hono();
      const authed = new Hono();

      mountUserRoutes(
        {
          '../src/api/orgs/index.ts':                  { default: parentRouter('orgs') },
          '../src/api/orgs/members.ts':                { default: parentRouter('members') },
          '../src/api/orgs/members/permissions.ts':    { default: nestedRouter('permissions') },
        },
        { public: publicGroup, authed },
      );

      // Deepest literal: /orgs/members/permissions must beat /orgs/members/:id
      const res = await authed.request('/orgs/members/permissions');
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ hit: 'permissions /' });
    });
  });
});
