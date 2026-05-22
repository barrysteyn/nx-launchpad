import { createMiddleware } from 'hono/factory';
import { loadCloudflareConfig } from 'libs/config-loader-node';
import type { AppEnv } from '../../types';

export const configMiddleware = createMiddleware<AppEnv>(async (c, next) => {
  const config = await loadCloudflareConfig(c.env.CONFIG_KV);
  c.set('config', config);
  await next();
});
