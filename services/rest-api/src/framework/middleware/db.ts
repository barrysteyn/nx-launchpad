import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { createMiddleware } from 'hono/factory';
import * as schema from '../../schema';
import type { AppEnv, Bindings } from '../../types';

export type Db = PostgresJsDatabase<typeof schema>;

// Per-request factory — see services/auth/src/worker/db.ts for full rationale
// on why we must NOT cache the postgres.js client at module scope.
export const createDb = (env: Bindings) => {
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
