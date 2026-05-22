import { Hono } from 'hono';
import { cors } from 'hono/cors';

import { authMiddleware } from './middleware/auth';
import { configMiddleware } from './middleware/config';
import { dbMiddleware } from './middleware/db';

import healthSubApp from './builtin-routes/health';
import { apiDiscoveryRoutes } from './builtin-routes/api-discovery';

import { mountUserRoutes, type UserModule } from './auto-mount';
import type { AppEnv } from './types';

// Vite eagerly imports every file under src/api/. Files that default-export
// a Hono sub-app get auto-mounted; everything else (types, shared helpers,
// etc.) is silently ignored. This lets `src/api/types.ts` and similar
// non-route files coexist naturally with route files in the same directory.
const userModules = import.meta.glob<UserModule<AppEnv>>(
  '../src/api/**/*.ts',
  { eager: true },
);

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

const publicUserRoutes = new Hono<AppEnv>();
mountUserRoutes(userModules, { public: publicUserRoutes, authed });

// Mount the public + authed groups under /api. Order: public first so its
// routes are evaluated before authed's catch-alls would otherwise apply.
app.route('/api', publicUserRoutes);
app.route('/api', authed);

export default app;
