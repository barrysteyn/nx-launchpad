import { betterAuth } from 'better-auth';
import { jwt, magicLink, admin, organization } from 'better-auth/plugins';
import { apiKey } from '@better-auth/api-key';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import * as schema from './schema';
import { sendEmail } from './email';
import { pbkdf2Password } from './password-pbkdf2';
import { createAfterAddMember } from './org-hooks';
import { parseSecrets } from './secrets-parser';
import type { Bindings } from './types';
import pkg from '../../package.json' with { type: 'json' };

// Read at module load. Vite resolves the JSON at build time so the flag is
// inlined as a constant — no runtime file I/O.
const multitenancyEnabled = pkg.multitenancyEnabled === true;

// Per-request factory. Cloudflare Workers' I/O isolation rule forbids reusing
// an I/O object across requests, and the better-auth instance holds a reference
// to the Drizzle adapter which holds a reference to the postgres.js client.
// So the entire auth instance must be rebuilt for every request.

// Drop the first label of the auth hostname to get the parent domain that
// should own the session cookie. Without this, better-auth's default scope
// is `auth.staging.<APEX>` itself, which doesn't cover sibling consumer
// hostnames like `staging.<APEX>` or `local.staging.<APEX>` — sign-in
// succeeds, cookie is set, but never reaches the consumer page → auth loop.
//
// Examples:
//   auth.staging.trymarketpilot.com → .staging.trymarketpilot.com
//     (covers staging.X, *.staging.X — local.staging.X for dev)
//   auth.trymarketpilot.com → .trymarketpilot.com
//     (covers X, *.X)
//   localhost → undefined (host-only cookie, fine for same-host dev)
function deriveCookieDomain(baseURL: string): string | undefined {
  const host = new URL(baseURL).hostname;
  const parts = host.split('.');
  if (parts.length < 2) return undefined;
  parts.shift();
  return '.' + parts.join('.');
}

export function createAuth(
  env: Bindings,
  dbInstance: PostgresJsDatabase<typeof schema>,
  ctx: ExecutionContext,
  options?: { forceMultitenancy?: boolean },
): ReturnType<typeof betterAuth> {
  const sesEnabled = !!env.AWS_SES_ACCESS_KEY;
  // forceMultitenancy is used by `auth.generate.ts` so schema generation
  // always emits the org tables regardless of the runtime flag — flipping
  // `multitenancyEnabled` then never requires a DB migration.
  const isMultitenancy = options?.forceMultitenancy ?? multitenancyEnabled;
  return betterAuth({
    baseURL: env.BETTER_AUTH_URL,
    trustedOrigins: env.TRUSTED_ORIGINS.split(','),
    secrets: parseSecrets(env.BETTER_AUTH_SECRETS),

    database: drizzleAdapter(dbInstance, { provider: 'pg', schema }),

    emailAndPassword: {
      enabled: true,
      // Only require verification when we can actually deliver the email.
      // Without this gate a prod deploy missing AWS_SES would silently lock
      // out every new signup with no way to request a resend.
      requireEmailVerification: sesEnabled,
      ...(env.ENVIRONMENT !== 'production' && { password: pbkdf2Password }),
      ...(sesEnabled && {
        sendResetPassword: async ({ user, url }) => {
          ctx.waitUntil(
            sendEmail(
              { to: user.email, subject: 'Reset your password', url },
              env,
            ),
          );
        },
      }),
    },

    emailVerification: {
      ...(sesEnabled && {
        sendVerificationEmail: async ({ user, url }) => {
          ctx.waitUntil(
            sendEmail(
              { to: user.email, subject: 'Verify your email address', url },
              env,
            ),
          );
        },
      }),
      sendOnSignUp: sesEnabled,
      autoSignInAfterVerification: true,
    },

    socialProviders: {},

    plugins: [
      ...(isMultitenancy
        ? [
            organization({
              organizationHooks: {
                afterAddMember: createAfterAddMember(dbInstance),
              },
            }),
          ]
        : []),
      admin(),
      jwt({
        jwt: {
          expirationTime: '1h',
          issuer: env.BETTER_AUTH_URL,
          audience: env.BETTER_AUTH_URL,
          definePayload: ({ user, session }) => ({
            id: user.id,
            email: user.email,
            role:
              ((user as Record<string, unknown>).role as string | undefined) ??
              null,
            ...(isMultitenancy && {
              orgId:
                ((session as Record<string, unknown>).activeOrganizationId as
                  | string
                  | undefined) ?? null,
            }),
          }),
        },
        jwks: {
          keyPairConfig: { alg: 'EdDSA' },
          jwksPath: '/.well-known/jwks.json',
        },
      }),
      ...(sesEnabled
        ? [
            magicLink({
              sendMagicLink: async ({ email, url }) => {
                ctx.waitUntil(
                  sendEmail(
                    { to: email, subject: 'Your magic link', url },
                    env,
                  ),
                );
              },
            }),
          ]
        : []),
      apiKey(),
    ],

    advanced: {
      crossSubDomainCookies: {
        enabled: true,
        domain: deriveCookieDomain(env.BETTER_AUTH_URL),
      },
      // SameSite=None on non-production so the cookie can travel cross-scheme.
      // Local dev runs at http://local.staging.<APEX>:5175 and talks to
      // https://auth.staging.<APEX>; with SameSite=Lax the browser treats
      // that HTTP→HTTPS hop as cross-site (schemeful-same-site, default in
      // Chrome) and refuses to attach the cookie → auth loop. SameSite=None
      // bypasses that gate. Defense-in-depth is still in place via
      // better-auth's originCheck middleware (validates Origin against
      // trustedOrigins). Production keeps better-auth's strict defaults
      // (SameSite=Lax + Secure).
      ...(env.ENVIRONMENT !== 'production' && {
        defaultCookieAttributes: {
          sameSite: 'none',
          // Development additionally drops Secure since the local auth worker
          // (if ever run) would serve over HTTP. Staging keeps Secure.
          ...(env.ENVIRONMENT === 'development' && { secure: false }),
        },
      }),
    },
  }) as unknown as ReturnType<typeof betterAuth>;
}
