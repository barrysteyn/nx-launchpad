import { Hono } from 'hono';
import type { Env } from 'hono';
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
  defaultCRUD: readonly CrudMethod[] | undefined,
): boolean {
  const kind = classifyRoute(route);
  // Custom routes and `/metadata` are unaffected by the filter.
  if (kind === 'custom' || kind === 'metadata') return true;
  // Undefined → keep all CRUD; otherwise check the allow-list.
  if (defaultCRUD === undefined) return true;
  return defaultCRUD.includes(kind);
}

/**
 * Rebuilds a Hono sub-app keeping only routes that pass the CRUD filter.
 * - When `defaultCRUD` is undefined → returns the input unchanged (no work).
 * - When set → drops the canonical CRUD routes not in the allow-list;
 *   custom routes and /metadata are always preserved.
 */
export function filterCrud<E extends Env>(
  router: Hono<E>,
  defaultCRUD: readonly CrudMethod[] | undefined,
): Hono<E> {
  if (defaultCRUD === undefined) return router;

  const filtered = new Hono<E>();
  for (const route of router.routes) {
    if (route.method === 'ALL') continue;
    if (!shouldKeepRoute({ method: route.method, path: route.path }, defaultCRUD)) continue;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Hono's RouterRoute.handler is heavily generic; .on() accepts the triplet
    filtered.on(route.method, route.path, route.handler as any);
  }
  return filtered;
}
