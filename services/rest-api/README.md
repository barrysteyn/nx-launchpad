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
