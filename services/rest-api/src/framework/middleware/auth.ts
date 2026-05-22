import { createMiddleware } from 'hono/factory';
import { jwtMiddleware, type AuthPayload } from 'libs/auth-node';
import type { AppEnv } from '../../types';

// In local mode we bypass JWT verification and inject a stub user so
// handlers reading `c.var.user` still work. Per-request `console.warn`
// keeps it visually obvious so local-mode can't quietly slip into a
// non-local deployment.
const LOCAL_DEV_USER: AuthPayload = {
  id: 'local-dev-user',
  email: 'dev@local',
};

export const authMiddleware = createMiddleware<AppEnv>(async (c, next) => {
  if (c.env?.ENVIRONMENT === 'local') {
    console.warn('⚠️  Auth bypassed (ENVIRONMENT=local)');
    c.set('user', LOCAL_DEV_USER);
    return next();
  }
  return jwtMiddleware((ctx) => ctx.env.AUTH_BASE_URL)(c, next);
});
