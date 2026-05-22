import { Hono } from 'hono';
import { cors } from 'hono/cors';

import { authMiddleware } from './middleware/auth';
import { configMiddleware } from './middleware/config';
import { dbMiddleware } from './middleware/db';

import healthSubApp from './builtin-routes/health';
import { apiDiscoveryRoutes } from './builtin-routes/api-discovery';

import { buildRouteIndex } from './auto-mount';
import { shouldKeepRoute } from './route-filter';
import type { RouteConfig } from './route-config';
import type { AppEnv } from './types';

// Vite eagerly imports every file under src/api/. Files that default-export
// a Hono sub-app get auto-mounted; everything else (types, shared helpers,
// etc.) is silently ignored. This lets `src/api/types.ts` and similar
// non-route files coexist naturally with route files in the same directory.
const userModules = import.meta.glob<{
  default?: Hono<AppEnv>;
  routeConfig?: RouteConfig;
}>('../src/api/**/*.ts', { eager: true });

// === Composition ===

const app = new Hono<AppEnv>();

app.use('*', cors());

// Built-in public routes
app.route('/api/health', healthSubApp);

// Authed group: every request runs through auth → config → db before reaching
// the user's handler. Auto-mounted user routes that opt into `public` skip this.
const authed = new Hono<AppEnv>();
authed.use(authMiddleware);
authed.use(configMiddleware);
authed.use(dbMiddleware);

// Built-in authed routes
authed.route('/api-discovery', apiDiscoveryRoutes(app));

// === Auto-mount user routes from src/api/ ===

const { mounts, conflicts } = buildRouteIndex(Object.keys(userModules));

if (conflicts.length > 0) {
  throw new Error(
    `Route mount conflicts in src/api/:\n  - ${conflicts.join('\n  - ')}`,
  );
}

// Public sub-app for routes opting in via `routeConfig.public: true`.
const publicUserRoutes = new Hono<AppEnv>();

for (const [globKey, mountPath] of Object.entries(mounts)) {
  const mod = userModules[globKey];
  // Skip files without a default Hono sub-app export (types, helpers, etc.).
  if (!mod.default) continue;
  const cfg = mod.routeConfig ?? {};
  const target = cfg.public ? publicUserRoutes : authed;
  target.route(mountPath, filterCrud(mod.default, cfg.defaultCRUD));
}

// Mount the public + authed groups under /api. Order: public first so its
// routes are evaluated before authed's catch-alls would otherwise apply.
app.route('/api', publicUserRoutes);
app.route('/api', authed);

// === Helpers ===

/**
 * Rebuilds a Hono sub-app keeping only routes that pass the CRUD filter.
 * - When `defaultCRUD` is undefined → returns the input unchanged.
 * - When set → drops the canonical CRUD routes not in the allow-list;
 *   custom routes and /metadata are always preserved.
 */
function filterCrud(
  router: Hono<AppEnv>,
  defaultCRUD: RouteConfig['defaultCRUD'],
): Hono<AppEnv> {
  if (defaultCRUD === undefined) return router;

  const filtered = new Hono<AppEnv>();
  for (const route of router.routes) {
    if (route.method === 'ALL') continue;
    if (!shouldKeepRoute({ method: route.method, path: route.path }, defaultCRUD)) continue;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Hono's RouterRoute.handler is heavily generic; .on() accepts a single method/path/handler triplet
    filtered.on(route.method, route.path, route.handler as any);
  }
  return filtered;
}

export default app;
