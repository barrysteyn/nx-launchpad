import type { Hyperdrive } from '@cloudflare/workers-types';
import type { AuthPayload } from 'libs/auth-node';

export type Bindings = {
  HYPERDRIVE: Hyperdrive;
  CONFIG_KV: KVNamespace;
  ENVIRONMENT: 'local' | 'staging' | 'production';
  PROJECT_NAME: string;
  AUTH_BASE_URL: string;
};

export type Variables = {
  user: AuthPayload;
  db: any;
  config: Record<string, unknown>;
};

export type AppEnv = {
  Bindings: Bindings;
  Variables: Variables;
};
