# Auth Service

Centralised authentication service for all apps in this monorepo. Built on [better-auth](https://better-auth.com), running as a Cloudflare Worker with a Neon Postgres database (via Cloudflare Hyperdrive).

## What it does

- **Email + password** auth with optional email verification (requires AWS SES)
- **Magic link** login via email (requires AWS SES)
- **JWT tokens** (EdDSA, 1 hour TTL) — verified by consumer apps without a round-trip to this service
- **API keys** for machine-to-machine auth
- **JWKS endpoint** at `/.well-known/jwks.json` for public key discovery
- **Cross-subdomain cookies** — a session on `auth.$URL` is valid across all `*.$URL` apps

## How auth works

1. Unauthenticated user visits a protected app → redirected to `https://auth.staging.$URL/login?redirect_uri=...`
2. After sign-in, better-auth sets a session cookie scoped to `.$URL` and redirects back
3. For API calls, apps call `authClient.token()` to get a short-lived JWT, sent as `Bearer` token
4. Consumer workers verify JWTs locally via JWKS — no round-trip to this service

---

## Setup and teardown

Use the Claude Code skills — they handle every step interactively:

- `/setup-auth-service` — provision Neon Postgres + Hyperdrive, migrate schema, deploy worker, set secrets
- `/teardown-auth-service` — delete worker, destroy Neon project + Hyperdrive, reset repo to pre-setup state

> **Note on Neon API keys.** If your `NEON_API_KEY` is project-scoped (rather than organization-wide), `terraform apply` will fail with HTTP 400 _"org_id is required"_. In that case, also set `NEON_ORG_ID` in your root `.env`. Both setup skills prompt for it lazily, and `.env.example` documents where to find the value. See [services/rest-api/README.md](../rest-api/README.md#neon-api-keys-org-wide-vs-project-scoped) for the full explanation of the two key flavours.

---

## Authorization model

The service runs both better-auth plugins together to support a hybrid model — multi-tenant businesses **plus** global internal staff who can impersonate any user.

| Plugin                                                              | What it adds                                                                                                       | Used for                             |
| ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ | ------------------------------------ |
| [`organization`](https://better-auth.com/docs/plugins/organization) | `organization`/`member`/`invitation` tables; per-org roles (`owner`, `admin`, `member`); `setActiveOrganization`   | Business tenants                     |
| [`admin`](https://better-auth.com/docs/plugins/admin)               | Global `role` column on `user` (`admin`/`user`); `impersonateUser` / `stopImpersonating`; `session.impersonatedBy` | Internal staff acting across tenants |

**JWT payload:**

```json
{
  "id": "user_abc123",
  "email": "alice@example.com",
  "role": "user",
  "orgId": "org_xyz"
}
```

`role` is the global admin-plugin role; `orgId` is the active organisation for the session.

**How org activation works:** when a user joins an organisation, a server-side `afterAddMember` hook sets `activeOrganizationId` on all their sessions. Subsequent JWTs carry `orgId` automatically — no client-side `setActive()` call needed.

### Internal staff (super-admin) flow

1. Bootstrap one initial admin (see below) — every subsequent admin is created by an existing admin via `authClient.admin.createUser({ ..., role: 'admin' })`.
2. To view a tenant's data, an admin calls `authClient.admin.impersonateUser({ userId })`. Better-auth swaps the session cookie and stamps `session.impersonatedBy` with the admin's user ID for audit.
3. Inside the impersonated session, call `authClient.organization.setActive({ organizationId })` to pin the active org. The membership check passes because the session now belongs to the target user, who _is_ a member.
4. `authClient.admin.stopImpersonating()` restores the original admin session.

By default the admin plugin forbids admin→admin impersonation — only `role: 'user'` accounts can be impersonated.

### Bootstrap the first admin

There is no admin to invite the first admin, so promote one user directly in Postgres:

```bash
CONN=$(terraform -chdir=services/auth/infra/environments/staging output -raw connection_uri)
psql "$CONN" -c "UPDATE \"user\" SET role = 'admin' WHERE email = 'your@email.com'"
```

Postgres treats `user` as a reserved keyword, so the table name must be double-quoted.

### Enforce in a worker

```typescript
app.get('/api/data', (c) => {
  const { role, orgId } = c.get('user');
  // Admins act through impersonation, so they reach this route as the
  // impersonated user with the target user's orgId — no special branch needed.
  if (!orgId) return c.json({ error: 'No active organisation' }, 403);
  // scope DB queries to orgId
});
```

---

## Using auth in consumer apps

### Browser (React SPA)

```typescript
// src/app/lib/auth-client.ts
import { createBrowserAuthClient } from 'libs/auth-browser';
export const authClient = createBrowserAuthClient(
  import.meta.env.VITE_AUTH_URL,
);
```

```typescript
const { data: session } = authClient.useSession();
await authClient.signOut();
```

`useSession()` is cross-tab aware — signing out in one tab updates all others within a second.

### Worker (Hono API)

```typescript
import { jwtMiddleware } from 'libs/auth-node';

const PUBLIC_API_ROUTES = new Set(['/api/health']);

app.use('/api/*', (c, next) => {
  if (PUBLIC_API_ROUTES.has(c.req.path)) return next();
  return jwtMiddleware(c.env.AUTH_URL)(c, next);
});
```

After the middleware, `c.get('user')` contains `{ id, email, role?, orgId? }` — `role` is the global admin-plugin role (e.g. `'admin'` for internal staff, `'user'` or null for tenants), and `orgId` is the active organisation for the session.

The `AUTH_URL` binding in `wrangler.jsonc` must point to the auth service (e.g. `https://auth.staging.$URL`).

### Protected by default

| Layer         | Protected by default                     | Opt out                                       |
| ------------- | ---------------------------------------- | --------------------------------------------- |
| React pages   | `__root.tsx` redirect via `useSession()` | `staticData: { isPublic: true }` on the route |
| API endpoints | Global `jwtMiddleware` on `/api/*`       | Add path to `PUBLIC_API_ROUTES`               |

---

## Local development

The auth service does not run locally — session cookies require HTTPS scoped to `.$URL`. Point local apps at staging instead:

```bash
# apps/<name>/.env.local
VITE_AUTH_URL=https://auth.staging.$URL
```

The staging auth service has `http://localhost:5173` in `TRUSTED_ORIGINS`.

---

## Secret rotation

`BETTER_AUTH_SECRETS` is a versioned comma-separated list: `<version>:<secret>`. To rotate:

1. Generate a new secret: `openssl rand -base64 256 | tr -d '\n'; echo`
2. Prepend the new version:
   ```bash
   npx wrangler secret put BETTER_AUTH_SECRETS -e staging
   # Enter: 2:newSecret,1:oldSecret
   ```
3. After all sessions signed with v1 expire (1 hour), drop the old entry.

---

## Nx targets

| Target                                   | Description                                               |
| ---------------------------------------- | --------------------------------------------------------- |
| `build:staging` / `:production`          | Build for deployment                                      |
| `deploy:staging` / `:production`         | Terraform + wrangler deploy                               |
| `db-generate`                            | Regenerate schema from better-auth config                 |
| `db-migrate:staging` / `:production`     | Apply schema migrations to Neon via `drizzle-kit migrate` |
| `tf-apply:staging` / `:production`       | Provision Neon project + Hyperdrive (Terraform)           |
| `tf-destroy:staging` / `:production`     | Destroy Neon + Hyperdrive                                 |
| `test` / `lint` / `format` / `typecheck` | Standard quality targets                                  |
