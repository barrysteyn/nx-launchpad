import type { Hyperdrive } from '@cloudflare/workers-types';
import type { AuthPayload } from 'libs/auth/server';
import type { Db } from './middleware/db';

// === Framework's required bindings ===
// Bindings the framework's middleware directly reads (HYPERDRIVE in db.ts,
// CONFIG_KV in config.ts, AUTH_BASE_URL + ENVIRONMENT in auth.ts). Every
// service consuming this framework MUST expose at least these — typically
// by extending this shape with its own service-specific bindings.
export type FrameworkBindings = {
  HYPERDRIVE: Hyperdrive;
  CONFIG_KV: KVNamespace;
  ENVIRONMENT: 'development' | 'staging' | 'production';
  AUTH_BASE_URL: string;
};

// === Framework's request-scoped variables ===
// Set by framework middleware (`authMiddleware` → `user`, `dbMiddleware` →
// `db`, `configMiddleware` → `config`). Always present in any authed route.
export type FrameworkVariables = {
  user: AuthPayload;
  db: Db;
  config: Record<string, unknown>;
};

// === Generic AppEnv ===
// Combines a service's bindings with the framework's variables.
// Services concretise this via `api/types.ts`:
//   export type AppEnv = FrameworkAppEnv<Bindings>;
export type AppEnv<TBindings extends FrameworkBindings = FrameworkBindings> = {
  Bindings: TBindings;
  Variables: FrameworkVariables;
};
