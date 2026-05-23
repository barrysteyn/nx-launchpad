import { createMiddleware } from 'hono/factory';
import { loadCloudflareConfig } from 'libs/config-loader-node';
import type { AppEnv } from '../types';

// Cache the resolved config per isolate so we don't hit KV + JSON.parse on
// every authed request. Module scope in Workers is per-isolate, not per-request,
// so this is safe. Config only changes via `nx run config:deploy-config:<env>`,
// which doesn't redeploy the worker — TTL bounds the staleness window.
const CACHE_TTL_MS = 60_000;
let cachedConfig: Record<string, unknown> | null = null;
let cacheExpiresAt = 0;

export const configMiddleware = createMiddleware<AppEnv>(async (c, next) => {
  const now = Date.now();
  if (!cachedConfig || now > cacheExpiresAt) {
    cachedConfig = await loadCloudflareConfig(c.env.CONFIG_KV);
    cacheExpiresAt = now + CACHE_TTL_MS;
  }
  c.set('config', cachedConfig);
  await next();
});
