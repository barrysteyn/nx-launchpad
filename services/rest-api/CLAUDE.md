# rest-api — Claude Notes

A Cloudflare Worker REST API. Hono, Drizzle, Neon Postgres via Hyperdrive. A service-local **framework** under `framework/` turns files in `src/api/` into routes and Drizzle entities into auto-CRUD.

The framework is service-local but designed to be extracted to `libs/` later. **Treat `framework/` as a library**: don't reach into `src/` from it, don't add service-specific behaviour there.

## The hard boundary: `framework/` vs `src/`

| Folder        | Contains                                                                                   | Who edits                                |
| ------------- | ------------------------------------------------------------------------------------------ | ---------------------------------------- |
| `framework/`  | Generic primitives (`createResourceRouter`, `defineEntity`, middleware, auto-mount, types) | Only when extending the framework itself |
| `src/api/`    | Route files — what hits the wire                                                           | All feature work                         |
| `src/schema/` | Drizzle entity definitions                                                                 | All schema work                          |
| `migrations/` | Versioned SQL (drizzle-kit output)                                                         | **Never by hand**                        |

If a change feels generic, it belongs in `framework/`. If it's specific to _this_ service's domain, it belongs in `src/`. Don't blur the line.

## Key files

| File                                        | Purpose                                                                                                    |
| ------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `framework/app.ts`                          | Composes the Hono app — CORS, middleware stack, built-in routes, calls `mountUserRoutes`                   |
| `framework/auto-mount.ts`                   | File-system → mount-path. **Sorts deepest-first** so nested literals beat parent `/:id`                    |
| `framework/resource-router.ts`              | `createResourceRouter(entity)` — POST/GET/GET:id/PUT/DELETE/metadata, with drizzle-zod validation          |
| `framework/route-filter.ts`                 | Filters generated CRUD against `routeConfig.defaultCRUD`                                                   |
| `framework/route-config.ts`                 | `RouteConfig` type (`public?`, `defaultCRUD?`)                                                             |
| `framework/define-entity.ts`                | The schema DSL — markers + `pgEnum` + `defineEntity`                                                       |
| `framework/middleware/auth.ts`              | JWT verification; bypasses in `ENVIRONMENT=development` and injects a stub user                            |
| `framework/middleware/db.ts`                | Per-request postgres.js + Drizzle. `prepare: false` is mandatory (see gotchas)                             |
| `framework/middleware/config.ts`            | Loads resolved config from `CONFIG_KV` into `c.var.config`                                                 |
| `framework/middleware/schema-registry.ts`   | Flattens `import.meta.glob` modules into Drizzle's `{ name: table }` shape                                 |
| `framework/builtin-routes/health.ts`        | `/api/health` + `/live` + `/ready`                                                                         |
| `framework/builtin-routes/api-discovery.ts` | `/api/api-discovery/endpoints` — deduped by method+path                                                    |
| `src/api/_types.ts`                         | Service-specific `Bindings` + concrete `AppEnv`. **Use `AppEnv` from here** in every route file            |
| `wrangler.jsonc`                            | `main: "framework/app.ts"`; KV + Hyperdrive bindings live inside each `env.<name>` block (never top-level) |
| `drizzle.config.ts`                         | `tsConfigPath: './tsconfig.worker.json'` so aliases resolve                                                |
| `tsconfig.json` (root)                      | Mirrors `paths` because drizzle-kit reads root tsconfig only                                               |

## Adding a route

1. Pick a path → create the file:
   - Flat resource → `src/api/<name>.ts`
   - Resource with sub-routes → `src/api/<name>/index.ts` + sibling files
   - Helper files (not routes) → prefix with `_`
2. Default-export a Hono sub-app — usually `createResourceRouter(entity)`.
3. Optional: named export `routeConfig` with `public` and/or `defaultCRUD`.
4. Custom actions on a resource — add them on the router _before_ the default export:

   ```ts
   const router = createResourceRouter(orgs);
   router.post('/:id/transfer-ownership', async (c) => { ... });
   export default router;
   ```

5. Always type sub-apps as `Hono<AppEnv>` where `AppEnv` is imported from `@api/_types` (not `@framework/types`) so the service's `Bindings` are visible.

**You do not need to register the file anywhere.** Vite's `import.meta.glob` in `framework/app.ts` picks it up and `mountUserRoutes` mounts it.

## Adding or changing a schema

1. Create or edit `src/schema/<name>.ts`.
2. Use the framework markers — `text`, `integer`, `boolean`, `timestamp`, `jsonb<T>`, `pgEnum`. Never call Drizzle's `pgTable` directly.
3. For enums: **re-export `.drizzle`** so drizzle-kit sees the `CREATE TYPE`:
   ```ts
   const status = pgEnum('product_status', ['AVAILABLE', 'OUT_OF_STOCK']);
   export const productStatusEnum = status.drizzle;
   ```
4. `defineEntity` adds `id` (UUID PK), `createdAt`, `modifiedAt` automatically — don't duplicate them.
5. After editing schema files: `npx nx run services/rest-api:db-generate`. Commit the new SQL file in `migrations/`.
6. Locally, `dev` re-runs `db-push-local` which syncs schema-from-code directly (no SQL file involved).

`jsonb<T>` makes every nested field of `T` optional (DeepPartial). That matches Postgres reality — it only enforces "some JSON", not shape. If a JSONB field is truly required, **promote it to a spine column** instead of typing it as required at the TS level.

### JSONB sub-field metadata

You can annotate individual JSONB keys via `meta.<jsonb-col>.fields = { <subkey>: <override> }`. These pass through verbatim into the `/metadata` response under a nested `fields` block.

The framework does **not** validate that declared sub-fields exist in the JSONB TS type. Two consequences worth remembering:

- Omit a sub-field from `meta.<col>.fields` → it's absent from the metadata response, even though it still exists in rows. Use this deliberately to keep transitional/internal JSONB keys off the public API surface.
- Declare a sub-field that isn't in the TS type → it appears in the response anyway. Adding a sub-field to clients requires editing both the TS shape and the meta block.

## Inside a handler

After framework middleware runs:

| Accessor       | Source             | Notes                                                                                  |
| -------------- | ------------------ | -------------------------------------------------------------------------------------- |
| `c.var.db`     | `dbMiddleware`     | Per-request Drizzle client; don't cache anywhere — Workers I/O isolation forbids reuse |
| `c.var.user`   | `authMiddleware`   | `{ id, email, ... }` from JWT, or stub user in development mode                        |
| `c.var.config` | `configMiddleware` | Resolved config blob from `CONFIG_KV`                                                  |
| `c.env`        | Cloudflare         | Bindings: `HYPERDRIVE`, `CONFIG_KV`, `ENVIRONMENT`, `AUTH_BASE_URL`, `PROJECT_NAME`    |

Public routes (`routeConfig.public: true`) skip auth, config, **and db** middleware. If a public route needs DB access, apply `dbMiddleware` to that sub-app explicitly — see `framework/builtin-routes/health.ts`.

## Tests

Vitest. Tests live under `framework/tests/` and use the path aliases — never relative paths into `framework/`.

```bash
npx nx run services/rest-api:test
```

Write a failing test first when fixing a framework bug; the existing precedence and discovery tests are good shape templates.

## Common gotchas

- **Hono matches by registration order.** Auto-mount sorts deepest-first so `/orgs/members` registers before `/orgs/:id`. If you bypass auto-mount and register routes manually, you must replicate this ordering yourself.
- **`app.routes` lists one entry per handler.** A route with middleware (e.g. `app.post('/x', validator, handler)`) appears twice. Anything that inspects `app.routes` must dedupe by `${method} ${path}` — see `builtin-routes/api-discovery.ts`.
- **`prepare: false` in `db.ts`** is mandatory. Hyperdrive's statement cache fights postgres.js prepared statements and produces intermittent "prepared statement does not exist" errors.
- **Never cache the postgres.js client at module scope.** Cloudflare Workers may reuse the isolate but not the socket — reuse leads to silent dropped queries. `createDb` is called per request.
- **Schema modules need a default export of `defineEntity(...)`.** The schema registry walks defaults only. Named-only exports won't be visible to `db.query.<name>`.
- **`pgEnum` requires the `.drizzle` re-export** in the same schema module. Without it, drizzle-kit's introspection misses the type and the generated migration omits `CREATE TYPE`.
- **`src/api/_types.ts` is named with the underscore on purpose.** Auto-mount would otherwise try to import it as a route module. Same rule for any non-route file in `src/api/` — prefix with `_`.
- **`wrangler.jsonc` top-level must not declare `kv_namespaces` or `hyperdrive` bindings.** Bindings live inside `env.<name>` blocks. Adding them at the top level breaks the environment-specific override pattern (this was a real regression — don't reintroduce it).
- **`drizzle-kit` reads the root `tsconfig.json`, not `tsconfig.worker.json`.** Path aliases must be mirrored in root tsconfig or drizzle-kit can't resolve `@schema/*`.
- **`tsconfig.worker.json` excludes `tests/` and `*.test.ts`.** Don't add types/imports there that only make sense for the worker bundle and expect tests to typecheck them.
- **Local Hyperdrive connection string comes from `WRANGLER_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE`** (in root `.env`). The `id` in `wrangler.jsonc` is ignored locally.
- **There is no `db-migrate` target.** The migrate step is inlined in `deploy:<env>`. If you want a standalone migrate, add it — but the simpler model is "migrations only run via deploy."

## What NOT to do

- **Don't hand-write CRUD** if `createResourceRouter` covers it. Use it, then add custom actions alongside.
- **Don't edit files under `migrations/`** after they're committed — generate a new migration instead.
- **Don't create a barrel `src/schema/index.ts`.** Vite's glob is the registry.
- **Don't import from `framework/` into `framework/middleware/*` with deep relative paths.** Use the existing structure; relative within-framework imports are fine but don't reach into `src/`.
- **Don't add `dev:<env>` for staging/production.** Local-only. Production runs in CF Workers.
- **Don't add `db-migrate:local`.** Local uses `push`. If you want to dry-run a migration locally, do it ad-hoc — adding a target encourages it as a normal step, which it isn't.
- **Don't catch errors and convert to 200.** Let Hono's error handler return 500 — silent success is worse than a loud failure.

## Workflow cheatsheet

```bash
# Day-to-day
npx nx run services/rest-api:dev              # everything, local
npx nx run services/rest-api:test             # vitest
npx nx run services/rest-api:typecheck        # tsc on worker config
npx nx run services/rest-api:lint             # eslint src

# After editing src/schema/*
npx nx run services/rest-api:db-generate      # writes migrations/000X_*.sql — commit it
npx nx run services/rest-api:db-check         # validates migration ordering / snapshot consistency
npx nx run services/rest-api:db-schema-fresh  # asserts schema has no uncommitted changes (CI preflight)

# Inspect local DB
npx nx run services/rest-api:db-studio        # drizzle studio against rest_api_local

# Pre-deploy sanity check (mirrors what CI runs on every PR)
npx nx run services/rest-api:tf-plan:staging          # terraform plan only
npx nx run services/rest-api:deploy-dry-run:staging   # wrangler deploy --dry-run

# Deploy (runs tf-apply → migrate → wrangler deploy)
npx nx run services/rest-api:deploy:staging
npx nx run services/rest-api:deploy:production
```

## Deployment flow

```
build:<env>  →  tf-apply (inline)  →  drizzle-kit migrate (inline)  →  wrangler deploy
```

The whole chain runs as `deploy:<env>`'s `commands` array — there is no `dependsOn` graph for migrate/apply because they all need `DATABASE_URL=$(terraform output)` from a freshly-applied stack.
