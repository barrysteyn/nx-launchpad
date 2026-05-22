# rest-api

A Cloudflare Worker REST API in this monorepo. Hono on TypeScript, Drizzle ORM, Neon Postgres via Hyperdrive. A small framework under `framework/` turns files in `src/api/` into HTTP routes and turns Drizzle entities into auto-generated CRUD.

## Local dev prerequisites

You need a running local Postgres and one entry in the root `.env`.

**Postgres** — handled automatically by `/dev-onboard` (it installs `postgresql@18` via brew and starts the service). If you set up the workspace by hand:

```bash
brew install postgresql@18
brew services start postgresql@18
```

**`.env`** — add the Hyperdrive local connection string (substitute your actual macOS username for `your-username`):

```bash
WRANGLER_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE=postgres://your-username@localhost:5432/rest_api_local
```

Wrangler reads this in local mode and ignores the Hyperdrive `id` in `wrangler.jsonc`. The database itself (`rest_api_local`) is created on first `serve` — you don't need to `createdb` it yourself.

The full list of root `.env` keys the rest-api uses:

| Key | Required for | Notes |
|---|---|---|
| `ENVIRONMENT=local` | Local | Bypasses auth, injects a stub user |
| `PROJECT_NAME` | Local + cloud | Used in resource naming and runtime branding |
| `WRANGLER_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE` | Local | Points wrangler at the local DB |
| `NEON_API_KEY` | `tf-apply` / `deploy` | Mint at <https://console.neon.tech/app/settings/api-keys> |
| `NEON_ORG_ID` | `tf-apply` / `deploy` (conditional) | Optional. Only set if your `NEON_API_KEY` is project-scoped (Neon API returns 400 "org_id is required" in that case). Find at Neon Console → org switcher → Settings → General information. |
| `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` | `tf-apply` / `deploy` | Needed for Worker + Hyperdrive provisioning |
| `URL` | `deploy` | Apex domain (e.g. `example.com`) — substituted into `wrangler.jsonc` by the setup skill |

---

## Getting started

```bash
npx nx run services/rest-api:serve
```

That target creates the local Postgres database if needed, syncs the schema, seeds local config into KV, and starts Vite at `http://localhost:5173`. Hit `/api/health/live` to confirm it's up.

In local mode (`ENVIRONMENT=local`) auth is bypassed and a stub user is injected. Anything else (`staging`, `production`) requires a real JWT.

---

## Cloud setup

Use the Claude Code skill — it handles every step interactively:

- `/setup-rest-api-service` — provision Neon Postgres + Hyperdrive, fill in `wrangler.jsonc` placeholders, deploy, run the first migration.

---

## Neon API keys: org-wide vs project-scoped

Neon migrated personal accounts to organization accounts during 2024–25, and the API now distinguishes between two flavours of key. This matters because Terraform uses your `NEON_API_KEY` to provision the Postgres project — one flavour works on its own, the other needs an extra hint.

| Key flavour | Where you mint it | `NEON_ORG_ID` required? |
|---|---|---|
| **Organization-wide** | `console.neon.tech/app/settings/api-keys` after your account has an org, OR Org switcher → org → Settings → API Keys | No — the key carries the org context, Neon resolves it server-side |
| **Project-scoped** | Inside a specific Neon project → Settings → API Keys | **Yes** — without `NEON_ORG_ID`, `terraform apply` fails with HTTP 400 *"org_id is required"* |
| **Legacy personal** | Pre-migration account that was never converted | No — grandfathered for now, but Neon may tighten this further |

### What to do

- **For most users**: mint an organization-wide key at `console.neon.tech/app/settings/api-keys`. Leave `NEON_ORG_ID` unset in `.env`. Both `services/auth` and `services/rest-api` deploys will work with just `NEON_API_KEY`.
- **If you accidentally minted a project-scoped key** (or you only have one and don't want to remint): add `NEON_ORG_ID=org-<…>` to your root `.env`. The Terraform module reads it as an optional input — when set, it's passed to `neon_project`; when unset, it's omitted entirely. Existing setups using org-wide keys are unaffected.
- **If `tf-apply` errors with *"org_id is required"***: that's the signal. Add `NEON_ORG_ID` and re-run.

### Finding your `org_id`

Neon Console → org switcher (top-left) → **Settings → General information**. The id is shown as `org-<adjective>-<noun>-<digits>` (e.g. `org-restless-silence-12345`). Once selected, the URL also contains it: `console.neon.tech/app/orgs/<id>/settings/general`.

Both `/setup-auth-service` and `/setup-rest-api-service` skills prompt for this lazily — they skip the prompt if `.env` already has it from a previous run.

---

## Adding a new entity — end to end

This is the recipe for exposing a new resource over HTTP — say, `customers`. You create two files, run one command, and the framework handles the rest (schema registry, route mounting, validation, metadata, deploy migrations).

### 1. Define the schema

Create `src/schema/customers.ts`:

```ts
import { defineEntity, text, jsonb, pgEnum } from '@framework/define-entity';

const tier = pgEnum('customer_tier', ['FREE', 'PRO', 'ENTERPRISE']);
export const customerTierEnum = tier.drizzle;  // required so drizzle-kit emits CREATE TYPE

export default defineEntity({
  table: 'customers',
  columns: {
    email: text({ notNull: true, unique: true }),
    name:  text(),
    tier:  tier({ notNull: true, default: 'FREE' }),
    data:  jsonb<{ companySize: number; notes: string }>(),
  },
});
```

No barrel file, no registration step — every file under `src/schema/*.ts` is auto-discovered at build time. See [Defining a schema](#defining-a-schema) for the full DSL.

### 2. Expose the API

Create `src/api/customers.ts`:

```ts
import { createResourceRouter } from '@framework/resource-router';
import customers from '@schema/customers';

export default createResourceRouter(customers);
```

This mounts at `/api/customers` with the full CRUD set plus `/metadata`. See [Generating CRUD from a schema](#generating-crud-from-a-schema) and [Per-file `routeConfig`](#per-file-routeconfig) if you need to restrict methods, mark it public, or add custom actions alongside.

### 3. Generate the migration

```bash
npx nx run services/rest-api:db-generate
```

Writes `migrations/000X_<name>.sql` containing the `CREATE TABLE` + `CREATE TYPE` DDL. Review it, then commit the SQL file alongside `customers.ts` and `customers.ts` (the route and schema files).

### 4. Try it locally

```bash
npx nx run services/rest-api:serve
```

`serve` re-syncs the local Postgres schema (via `db-push-local`) on every start, so your new table is ready immediately. Hit:

```bash
curl http://localhost:5173/api/customers/metadata
curl -X POST http://localhost:5173/api/customers \
  -H 'content-type: application/json' \
  -d '{"email":"alice@example.com","tier":"PRO"}'
```

No restart needed for schema-only iterations — re-run `serve` and the changes pick up.

### 5. Ship it

Once the migration SQL is committed:

```bash
npx nx run services/rest-api:deploy:staging
```

The deploy chain runs `terraform apply` → `drizzle-kit migrate` (applies any new migration files against the staging Neon DB) → `wrangler deploy`. Same shape for `:production`.

### Common variations

| You want… | How |
|---|---|
| Read-only API | Add `export const routeConfig: RouteConfig = { defaultCRUD: ['list', 'read'] }` to the route file |
| Public route (no JWT) | `routeConfig: { public: true }` |
| Custom action alongside CRUD | `const router = createResourceRouter(customers); router.post('/:id/upgrade', …); export default router;` |
| Nested sub-routes (e.g. `/api/customers/contracts`) | Switch to a folder: `src/api/customers/index.ts` + `src/api/customers/contracts.ts` |
| Helpers shared between route files | Prefix with `_`: `src/api/_helpers.ts` (not mounted) |
| Per-field metadata for client forms | `meta: { name: { label: 'Full Name', sortable: true } }` on `defineEntity` |
| Per-JSONB-key metadata | `meta.data.fields = { companySize: { label: 'Company size', type: 'number' } }` — see [Annotating JSONB sub-fields](#annotating-jsonb-sub-fields) |

---

## Adding a route

Drop a `.ts` file under `src/api/`. Its default export must be a Hono sub-app. The file path becomes the mount path.

| File | Mounts at |
|---|---|
| `src/api/products.ts` | `/api/products` |
| `src/api/orgs/index.ts` | `/api/orgs` |
| `src/api/orgs/members.ts` | `/api/orgs/members` |
| `src/api/foo/bar/baz.ts` | `/api/foo/bar/baz` |

Files or folders starting with `_` are **private** — never mounted. Use them for helpers next to the routes that consume them (e.g. `_helpers.ts`, `_internal/utils.ts`).

If two files resolve to the same mount path (e.g. `foo.ts` *and* `foo/index.ts`), the framework throws on startup.

---

## Generating CRUD from a schema

```ts
// src/api/products.ts
import { createResourceRouter } from '@framework/resource-router';
import products from '@schema/products';

export default createResourceRouter(products);
```

That gives you, under `/api/products`:

| Method | Path | Behaviour |
|---|---|---|
| `GET`    | `/`          | List all rows |
| `POST`   | `/`          | Create — body validated against the schema |
| `GET`    | `/:id`       | Read |
| `PUT`    | `/:id`       | Partial update |
| `DELETE` | `/:id`       | Delete (204 on success) |
| `GET`    | `/metadata`  | Field metadata for clients (types, enum values, labels) |

Add custom routes alongside the generated CRUD:

```ts
const router = createResourceRouter(orgs);
router.post('/:id/transfer-ownership', async (c) => { /* ... */ });
export default router;
```

---

## Per-file `routeConfig`

Export a `routeConfig` object to tune behaviour for one file:

```ts
import type { RouteConfig } from '@framework/route-config';

export const routeConfig: RouteConfig = {
  public: true,                   // skip auth + DB middleware
  defaultCRUD: ['list', 'read'],  // keep only GET / and GET /:id
};
```

| Field | Effect |
|---|---|
| `public: true` | Mount under the public group — no JWT required |
| `defaultCRUD` | Whitelist generated CRUD methods (`'create' \| 'list' \| 'read' \| 'update' \| 'delete'`). Custom routes and `/metadata` are always kept. |

Omit `routeConfig` for the default: authed, full CRUD.

---

## Defining a schema

```ts
// src/schema/products.ts
import { defineEntity, text, integer, jsonb, pgEnum } from '@framework/define-entity';

const status = pgEnum('product_status', ['AVAILABLE', 'OUT_OF_STOCK']);
export const productStatusEnum = status.drizzle;  // re-export so drizzle-kit emits CREATE TYPE

export default defineEntity({
  table: 'products',
  columns: {
    name:       text({ notNull: true }),
    priceCents: integer({ notNull: true }),
    status:     status({ notNull: true }),
    data:       jsonb<{ description: string; tags: string[] }>({ notNull: true }),
  },
  indexes: [{ on: "data->>'sku'", name: 'products_sku_idx' }],
  meta: {
    priceCents: { label: 'Price (cents)', sortable: true },
  },
});
```

`defineEntity` wraps Drizzle's `pgTable` and adds `id` (UUID PK), `createdAt`, and `modifiedAt` automatically. The default export is the table you hand to `createResourceRouter`.

`jsonb<T>()` treats `T` as a shape hint only — every nested field is optional, matching Postgres reality. If a field is genuinely required, promote it out of JSONB into a real column.

The framework picks up every file under `src/schema/*.ts` automatically — no manual registration.

### Annotating JSONB sub-fields

You can attach metadata to individual JSONB keys by nesting them under `meta.<jsonb-column>.fields`:

```ts
meta: {
  data: {
    label: 'Product data',
    fields: {
      description:    { label: 'Description',       type: 'text' },
      warrantyMonths: { label: 'Warranty (months)', type: 'number', sortable: true },
    },
  },
},
```

`GET /metadata` then returns the `fields` block nested under the JSONB column. Clients that don't care about sub-field structure can ignore it.

**Contract:** the framework does **not** introspect the JSONB TypeScript shape at runtime. Sub-fields you declare here show up in the metadata response; sub-fields you omit are invisible to clients (even though they still exist in actual rows). Spine columns work the other way around — every column always appears in metadata with derived defaults.

---

## Built-in routes

| Route | Auth | Purpose |
|---|---|---|
| `GET /api/health/live` | public | Liveness probe — returns immediately |
| `GET /api/health/ready` | public | Readiness probe — pings the DB |
| `GET /api/health` | public | Overall health — pings the DB |
| `GET /api/api-discovery/endpoints` | authed | Lists every registered route (deduped) |

---

## Inside a handler

After the framework's middleware runs, every authed handler has:

| Accessor | Contents |
|---|---|
| `c.var.db`     | Drizzle client (Postgres via Hyperdrive) |
| `c.var.user`   | `{ id, email, ... }` from the verified JWT (or a stub in local mode) |
| `c.var.config` | The resolved app config blob |

---

## Schema changes

| Workflow | When | Command |
|---|---|---|
| **Push** | Local dev — schema syncs on every `serve` | (automatic) |
| **Generate** | After editing `src/schema/*.ts`, before opening a PR | `nx run services/rest-api:db-generate` |
| **Migrate** | Runs automatically inside `deploy:<env>` against Neon | (automatic) |

Commit the generated SQL files in `migrations/`. Never edit them by hand.

---

## Deploy

```bash
nx run services/rest-api:deploy:staging
nx run services/rest-api:deploy:production
```

Each deploy runs: `terraform init` → `terraform apply` → `drizzle-kit migrate` → `wrangler deploy`.

---

## Nx targets

| Target | What it does |
|---|---|
| `serve` | Local dev — sets up DB, pushes schema, seeds KV, starts Vite |
| `build:staging` / `:production` | Build the worker bundle |
| `deploy:staging` / `:production` | Terraform apply, migrate, wrangler deploy |
| `db-setup-local` | Create the local Postgres database if it doesn't exist |
| `db-push-local` | Sync schema from code to the local DB (no SQL files) |
| `db-studio` | Open Drizzle Studio against the local DB |
| `db-generate` | Generate a new versioned migration SQL from schema changes |
| `tf-init` / `tf-plan` / `tf-apply` / `tf-destroy` (`:staging` / `:production`) | Manage the Terraform stack |
| `tf-fmt` / `tf-validate` / `tf-init-local` | Local Terraform quality checks |
| `lint` / `format` / `typecheck` / `test` | Standard quality targets |

---

## Path aliases

| Alias | Resolves to | Use for |
|---|---|---|
| `@framework/*` | `framework/*` | Framework primitives (`createResourceRouter`, `defineEntity`, types) |
| `@schema/*`    | `src/schema/*` | Drizzle entity definitions |
| `@api/*`       | `src/api/*` | Cross-route helpers (e.g. shared `_types.ts`) |
