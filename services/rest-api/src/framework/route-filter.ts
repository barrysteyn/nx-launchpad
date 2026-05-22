import type { CrudMethod } from './route-config';

type RouteEntry = { method: string; path: string };

// The five canonical CRUD shapes that `createResourceRouter` auto-generates,
// plus `/metadata`. Anything not matching these patterns is treated as a
// user-added custom route and always kept regardless of `defaultCRUD`.
const CANONICAL: ReadonlyArray<readonly [string, string, CrudMethod | 'metadata']> = [
  ['POST',   '/',         'create'],
  ['GET',    '/',         'list'],
  ['GET',    '/:id',      'read'],
  ['PUT',    '/:id',      'update'],
  ['DELETE', '/:id',      'delete'],
  ['GET',    '/metadata', 'metadata'],
];

export function classifyRoute(route: RouteEntry): CrudMethod | 'metadata' | 'custom' {
  for (const [method, path, kind] of CANONICAL) {
    if (route.method === method && route.path === path) return kind;
  }
  return 'custom';
}

export function shouldKeepRoute(
  route: RouteEntry,
  defaultCRUD: CrudMethod[] | undefined,
): boolean {
  const kind = classifyRoute(route);
  // Custom routes and `/metadata` are unaffected by the filter.
  if (kind === 'custom' || kind === 'metadata') return true;
  // Undefined → keep all CRUD; otherwise check the allow-list.
  if (defaultCRUD === undefined) return true;
  return defaultCRUD.includes(kind);
}
