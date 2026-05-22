import type { Hyperdrive } from '@cloudflare/workers-types';
import type { AuthPayload } from 'libs/auth-node';
import type { Db } from './framework/middleware/db';

export type Bindings = {
  HYPERDRIVE: Hyperdrive;
  CONFIG_KV: KVNamespace;
  ENVIRONMENT: 'local' | 'staging' | 'production';
  PROJECT_NAME: string;
  AUTH_BASE_URL: string;
};

export type Variables = {
  user: AuthPayload;
  db: Db;
  config: Record<string, unknown>;
};

export type AppEnv = {
  Bindings: Bindings;
  Variables: Variables;
};
