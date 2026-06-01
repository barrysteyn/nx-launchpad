import { createMiddleware } from 'hono/factory';
import { jwtMiddleware, type AuthPayload } from 'libs/auth/server';
import type { AppEnv } from '../types';

// In development mode we bypass JWT verification and inject a stub user so
// handlers reading `c.var.user` still work. Per-request `console.warn`
// keeps it visually obvious so development-mode can't quietly slip into a
// non-development deployment.
const DEV_USER: AuthPayload = {
  id: 'local-dev-user',
  email: 'dev@local',
};

export const authMiddleware = createMiddleware<AppEnv>(async (c, next) => {
  if (c.env?.ENVIRONMENT === 'development') {
    console.warn('⚠️  Auth bypassed (ENVIRONMENT=development)');
    c.set('user', DEV_USER);
    return next();
  }
  return jwtMiddleware((ctx) => ctx.env.AUTH_BASE_URL)(c, next);
});
