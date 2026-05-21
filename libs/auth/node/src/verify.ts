import { jwtVerify, createRemoteJWKSet } from 'jose';
import type { Context, MiddlewareHandler } from 'hono';

export const ADMIN_ROLE = 'admin' as const;

export interface AuthPayload {
  id: string;
  email: string;
  // single-tenant mode (admin plugin)
  role?: string | null;
  // multi-tenant mode (organization plugin)
  orgId?: string | null;
  [key: string]: unknown;
}

const jwksCache = new Map<string, ReturnType<typeof createRemoteJWKSet>>();

export async function verifyToken(
  token: string,
  authBaseUrl: string,
): Promise<AuthPayload> {
  let JWKS = jwksCache.get(authBaseUrl);
  if (!JWKS) {
    JWKS = createRemoteJWKSet(new URL(`${authBaseUrl}/api/auth/.well-known/jwks.json`));
    jwksCache.set(authBaseUrl, JWKS);
  }
  const { payload } = await jwtVerify(token, JWKS, {
    issuer: authBaseUrl,
    audience: authBaseUrl,
  });
  return payload as AuthPayload;
}

function looksLikeJwt(token: string): boolean {
  // JWTs have exactly three base64url segments separated by '.'
  const parts = token.split('.');
  return parts.length === 3 && parts.every((p) => p.length > 0);
}

export async function verify(
  token: string,
  authBaseUrl: string,
): Promise<AuthPayload> {
  if (looksLikeJwt(token)) {
    return verifyToken(token, authBaseUrl);
  }
  throw new Error('Session tokens are not supported yet — only JWTs are accepted at this time.');
}

export function jwtMiddleware(
  authBaseUrl: string | ((c: Context) => string),
): MiddlewareHandler {
  return async (c: Context, next) => {
    const header = c.req.header('Authorization');
    if (!header?.startsWith('Bearer ')) {
      return c.json({ error: 'Unauthorized' }, 401);
    }
    const token = header.slice(7);
    try {
      const url = typeof authBaseUrl === 'function' ? authBaseUrl(c) : authBaseUrl;
      const user = await verifyToken(token, url);
      c.set('user', user);
      await next();
    } catch {
      return c.json({ error: 'Unauthorized' }, 401);
    }
  };
}
