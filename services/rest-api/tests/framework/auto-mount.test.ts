import { describe, it, expect } from 'vitest';
import { fileToMountPath, buildRouteIndex } from '@framework/auto-mount';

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
