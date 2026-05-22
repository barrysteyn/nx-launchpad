import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { createMiddleware } from 'hono/factory';
import { buildSchemaRegistry } from './schema-registry';
import type { AppEnv, FrameworkBindings } from '../types';

// Build-time: Vite's `import.meta.glob` expands this into an object of every
// matching module, eagerly imported and inlined into the worker bundle. New
// file under `src/schema/`? Auto-registered — no edits needed here.
// `buildSchemaRegistry` then flattens those modules into the `{ name: table }`
// shape Drizzle's runtime expects so `db.query.<name>` works.
const schemaModules = import.meta.glob<Record<string, unknown>>(
  '../../src/schema/*.ts',
  { eager: true },
);
const schema = buildSchemaRegistry(schemaModules);

export type Db = PostgresJsDatabase<typeof schema>;

// Per-request factory — see services/auth/src/worker/db.ts for full rationale
// on why we must NOT cache the postgres.js client at module scope.
export const createDb = (env: FrameworkBindings) => {
  const client = postgres(env.HYPERDRIVE.connectionString, {
    prepare: false,
    fetch_types: false,
    max: 1,
    onnotice: () => {},
  });
  const db: Db = drizzle(client, { schema });
  return { client, db };
};

export const dbMiddleware = createMiddleware<AppEnv>(async (c, next) => {
  const { client, db } = createDb(c.env);
  c.set('db', db);
  await next();
  // Schedule the client teardown so it doesn't block the response.
  c.executionCtx.waitUntil(client.end({ timeout: 0 }));
});
