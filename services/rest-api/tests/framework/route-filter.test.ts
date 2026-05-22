import { describe, it, expect } from 'vitest';
import { classifyRoute, shouldKeepRoute } from '@framework/route-filter';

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
