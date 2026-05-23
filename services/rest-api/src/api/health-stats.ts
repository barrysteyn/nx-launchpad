import { Hono } from 'hono';
import type { RouteConfig } from '@framework/route-config';
import type { AppEnv } from '@api/_types';

export const routeConfig: RouteConfig = {
  public: true,
};

const app = new Hono<AppEnv>();

app.get('/', (c) =>
  c.json({
    service: 'rest-api',
    environment: c.env.ENVIRONMENT,
    timestamp: new Date().toISOString(),
  }),
);

export default app;
