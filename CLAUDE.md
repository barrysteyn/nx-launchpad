# Claude Code Instructions

VERY IMPORTANT:

- DO NOT OVER ENGINEER THINGS. Always opt for the most simple solution possible.
- When asked a question, NEVER EVER think it is an instruction to take action. Always answer, and then only ask before you take action.
- Never push to remote git without first asking.

## Git Commits

Always use [Conventional Commits](https://www.conventionalcommits.org/) format for all commit messages:

```
<type>(<optional scope>): <description>
```

Valid types:

- `feat` — a new feature
- `fix` — a bug fix
- `chore` — maintenance tasks (deps, config, tooling)
- `docs` — documentation changes only
- `refactor` — code change that neither fixes a bug nor adds a feature
- `test` — adding or updating tests
- `ci` — CI/CD pipeline changes
- `build` — changes to the build system or external dependencies
- `perf` — performance improvements
- `style` — formatting, whitespace (no logic change)

Examples:

- `feat(analyzer): add crawl depth configuration`
- `fix(api): handle null response from upstream`
- `chore: update nx and package dependencies`
- `docs: update README with setup instructions`

This is required for the GitHub PR checks to pass — `.github/workflows/commit-lint.yml` validates every commit in a PR against `@commitlint/config-conventional`.

### Merging branches

When asked to merge a branch (locally via `git merge`, or by merging a GitHub PR), the resulting commit(s) on `main` must also be conventional:

- **Local `git merge`** — never use the default "Merge branch 'X'" message. Either:
  - `git merge --squash` then craft a conventional commit (`git commit -m "<type>(<scope>): <description>"`), or
  - `git rebase` to preserve individual commits (each must already be conventional), or
  - `git merge -m "<type>(<scope>): <description>"` to provide an explicit conventional message inline.
- **GitHub PR merge** — prefer squash-merge (the PR title becomes the commit message) or rebase-merge (preserves individual commits). Avoid "Create a merge commit" unless you set a conventional message.

Verify the merge commit message before pushing — Commit Lint applies to it too.

### Moving pointer tags

CI maintains two moving tags on `origin`: `staging` and `production`. Each points at the version (`vX.Y.Z`) currently deployed to that environment, and the release/manual-deploy workflows force-update them. A plain `git fetch` will reject these with `[rejected] staging -> staging (would clobber existing tag)` once they've advanced. `/dev-onboard` configures the local repo to accept the force-updates automatically (`+refs/tags/*:refs/tags/*` in the fetch refspec + `remote.origin.pruneTags = true`); on a one-off basis the same effect comes from `git fetch --tags --force`. Do not push these tags by hand — let the workflows own them.

## Project CI Profile (`project.json` convention)

The CI pipeline (`.github/actions/nx-affected`) reads `metadata.ci.profile` from each project to determine what tooling to install. Every `project.json` must include this key.

```json
{
  "metadata": {
    "ci": {
      "profile": "<profile>"
    }
  }
}
```

Valid profiles:

- `default` — Node/TypeScript only (no extra tooling)
- `python-uv` — sets up Python 3.11 and uv

If `metadata.ci.profile` is absent, the pipeline defaults to `"default"`. Always set it explicitly so the project's requirements are clear.

## Nx Project Naming Convention

Every Nx project's `name` field must be prefixed with its top-level folder, separated by `/`. The Nx project name is the single source of truth — it doubles as the TypeScript path alias and the import specifier, so the same string appears everywhere a project is referenced.

| Project root          | Project name                                                                |
| --------------------- | --------------------------------------------------------------------------- |
| `apps/<name>`         | `apps/<name>`                                                               |
| `services/<name>`     | `services/<name>`                                                           |
| `libs/<single>`       | `libs/<single>`                                                             |
| `libs/<group>/<leaf>` | `libs/<group>-<leaf>` (single `libs/` prefix, group + leaf joined with `-`) |
| `config`              | `config` (sole exception — repo-root project)                               |

Examples in this repo:

| Root                      | Name                      |
| ------------------------- | ------------------------- |
| `services/auth`           | `services/auth`           |
| `libs/infra`              | `libs/infra`              |
| `libs/utils/node`         | `libs/utils-node`         |
| `libs/auth/browser`       | `libs/auth-browser`       |
| `libs/config-loader/node` | `libs/config-loader-node` |

**This name is used in every reference site — keep them in sync:**

1. `project.json` `name` field
2. TypeScript `tsconfig*.json` `paths` keys (e.g. `"libs/utils-node": ["..."]`)
3. Vitest/Vite `resolve.alias` keys
4. `import` statements in source (e.g. `import { logger } from 'libs/utils-node'`)
5. `vi.mock(...)` calls
6. CLI invocations: `npx nx run libs/utils-node:test`, `npx nx run services/auth:deploy:staging`

The npm `package.json` `name` field (when present, e.g. `services/auth/package.json`) is **not** governed by this convention — it stays npm-valid (no slashes outside `@scope/name`) and is only used for npm workspace identity, never for imports.

### Rule for new generators

When creating a generator under `tools/generators/`, the first argument to `addProjectConfiguration(...)` must be the folder-prefixed name:

```ts
addProjectConfiguration(tree, `apps/${appName}`, {
  name: `apps/${appName}`,
  // ...
});
```

Generated templates that wire path aliases (in `tsconfig*.json`, `vite.config.ts`, `vitest.config.ts`) must use the same folder-prefixed form for the alias key.

## Environment Configuration

### ENVIRONMENT

`ENVIRONMENT` is the universal environment variable that controls which config layer is active. Valid values: `development`, `staging`, `production`.

Set it in your root `.env` file:

```bash
ENVIRONMENT=development
```

The `config` project resolves `config/files/default.yaml` and deep-merges `config/files/{ENVIRONMENT}.yaml` on top — environment values win on conflict. At runtime, apps load the pre-resolved config via `libs/config-loader`.

### SSM path convention

SSM parameters must follow `/{project_name}/{environment}/{service}/{secret}` (e.g. `/nx-launchpad/staging/stripe/secret-key`). Because the environment is part of the path, SSM references must live in the environment overlay files (`staging.yaml`, `production.yaml`) — never in `default.yaml`.

In CI/CD, `ENVIRONMENT` is set by the deploy pipeline to match the target environment.

### PROJECT_NAME

`PROJECT_NAME` is the universal variable that namespaces all AWS and Cloudflare resources. It must be set once — every shared Terraform module (`libs/infra/terraform/modules/aws/lambda`, `libs/infra/terraform/modules/aws/api-gateway`, `libs/infra/terraform/modules/cloudflare/kv`) uses it to compute resource names following the convention:

```
${project_name}-${environment}-${app_name}
```

Set it in your root `.env` file (alongside `ENVIRONMENT`):

```bash
PROJECT_NAME=your-project-name
```

There is **no default** — Terraform will error if it is not set. Each fork of this repo must choose a unique project name that becomes a stable prefix for all infrastructure resources.

Nx targets that run Terraform automatically derive `TF_VAR_project_name` from `PROJECT_NAME` — you never need to set `TF_VAR_project_name` directly.

In CI/CD, `PROJECT_NAME` must be set as a GitHub Actions variable (`vars.PROJECT_NAME`) — see the deploy workflow.

### Terraform backend config

The remote-state S3 bucket name is committed in `libs/infra/terraform/backend.hcl` (single source of truth — no `.local` overlay). A fresh fork ships with `bucket = "<placeholder-bucket>"`; `/onboard` Step 2.5 replaces it with the fork's real bucket. The file is protected from upstream overwrites by a `merge=ours` rule in `.gitattributes`, with the driver registered by `scripts/setup.sh` (`git config merge.ours.driver true`).

### Passing env vars to Terraform

Terraform only reads environment variables that have the `TF_VAR_` prefix — it will not pick up `CLOUDFLARE_ACCOUNT_ID` or `CLOUDFLARE_API_TOKEN` directly. Any Nx target that runs `terraform plan` or `terraform apply` must map these inline:

```bash
TF_VAR_project_name=$PROJECT_NAME \
TF_VAR_cloudflare_account_id=$CLOUDFLARE_ACCOUNT_ID \
TF_VAR_cloudflare_api_token=$CLOUDFLARE_API_TOKEN \
terraform apply -auto-approve
```

**Rule:** when adding a new Nx target that runs Terraform, prepend all required `TF_VAR_*` mappings inline on the command. Only include the variables that the module actually declares — AWS-only modules (Lambda, API Gateway) only need `TF_VAR_project_name`. Modules that use Cloudflare resources also need `TF_VAR_cloudflare_account_id` and `TF_VAR_cloudflare_api_token`.

Currently:

| Project               | Cloudflare Terraform resources   | Extra TF*VAR* vars needed                                                                                                                |
| --------------------- | -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `config`              | Yes (KV namespace)               | `environment`, `cloudflare_account_id`, `cloudflare_api_token`                                                                           |
| `auth`                | Yes (Hyperdrive + Neon Postgres) | `environment`, `cloudflare_account_id`, `cloudflare_api_token` (Neon's provider reads `NEON_API_KEY` from env directly — see note below) |
| Node.js / Python apps | No (Lambda + API Gateway only)   | `environment`                                                                                                                            |

The `kislerdm/neon` Terraform provider reads `NEON_API_KEY` from the environment directly. Unlike the Cloudflare token (which is plumbed via `TF_VAR_cloudflare_api_token` because it's passed inline to `provider "cloudflare" { api_token = ... }`), the Neon provider receives no inline argument and consumes the env var natively — so Nx targets append `NEON_API_KEY=$NEON_API_KEY` to the command line but do **not** add a `TF_VAR_neon_api_key=...` prefix.

## Shared Libraries

Reusable code lives in `libs/` and is consumed by apps via TypeScript path aliases — no `package.json` required in the lib.

### libs/utils

Language-specific utility libraries. See [libs/utils/README.md](libs/utils/README.md) for full documentation.

| Project           | Path               | Contents                                                         |
| ----------------- | ------------------ | ---------------------------------------------------------------- |
| `libs/utils-node` | `libs/utils/node/` | Logger (OTEL + BetterStack), `isJsonObjectOrArray`, `chunkArray` |

**Logger:** import from `libs/utils-node`. Requires `BETTERSTACK_TOKEN` env var in non-development environments, `SERVICE_NAME` for log attribution. Always call `flushLogger()` at the end of Lambda handlers.

### libs/config-loader

Per-language runtime loaders. Reads the pre-resolved config blob from DynamoDB (staging/production) or a local JSON file (development). See [libs/config-loader/README.md](libs/config-loader/README.md) for full documentation.

| Project                     | Path                         |
| --------------------------- | ---------------------------- |
| `libs/config-loader-node`   | `libs/config-loader/node/`   |
| `libs/config-loader-python` | `libs/config-loader/python/` |

## Generating Apps

Use the `tools` generators to scaffold new applications. Never create app scaffolding by hand.

### Python (uv)

```bash
npx nx generate tools:python-app <app-name>
```

Or use the `/generate-python-app` skill in Claude Code — it will prompt for all options and run the full generation and verification flow automatically.

The generator handles:

- Python app scaffold (`src/`, `tests/`, `pyproject.toml`, `.python-version`)
- `project.json` with all standard targets (`lint`, `format`, `test`, `build`, `dev`, and all `tf-*` / `deploy` targets if infra was selected)
- Lambda Terraform infra for staging and production (optional)
- API Gateway wired to the Lambda (optional)
- Runs `uv sync` automatically to generate `uv.lock`

After generating, commit `pyproject.toml` and `uv.lock`. Do not commit `requirements.txt` (it is gitignored).

### Node.js (TypeScript)

```bash
npx nx generate tools:node-app <app-name>
```

Or use the `/generate-node-app` skill in Claude Code — it will prompt for all options, run the generator, verify the scaffold, and run lint/format/typecheck/test/build to confirm everything works — no manual steps required.

The generator handles:

- Node.js/TypeScript app scaffold (`src/main.ts`, `tests/main.test.ts`, `tsconfig.json`, `.node-version`)
- `project.json` with all standard targets (`lint`, `format`, `typecheck`, `test`, `build`, `dev`, and all `tf-*` / `deploy` targets if infra was selected)
- Lambda Terraform infra for staging and production (optional)
- API Gateway wired to the Lambda (optional)
- Runs `npm install --legacy-peer-deps` automatically to keep the lock file in sync

You will be prompted for:

| Prompt              | Description                                | Default |
| ------------------- | ------------------------------------------ | ------- |
| Name                | App name in kebab-case                     | —       |
| Description         | Short description of the app               | —       |
| Include infra       | Include AWS Terraform infrastructure       | yes     |
| Include API Gateway | Include API Gateway in front of the Lambda | yes     |

### Node.js App Structure

```
apps/<name>/
  src/
    main.ts               ← Lambda handler + main() entry point
  tests/
    main.test.ts
  tsconfig.json           ← CJS target ("module": "commonjs"), types: ["node"]
  vitest.config.ts
  eslint.config.js        ← CJS flat config (no "type": "module")
  package.json            ← workspace member; identity fields only (no "type" field)
  .node-version
  project.json
  infra/                  ← present if infra was selected
    services/
      main.tf             ← Lambda (nodejs22.x, handler: main.handler) + API Gateway
      variables.tf
    environments/
      staging/
      production/
```

Key details:

- **Runtime:** `nodejs22.x` Lambda
- **Handler:** `main.handler` — the compiled `dist/main.js` exports a named `handler` function
- **Build:** `npx tsc` compiles to `dist/`; the Lambda `source_path` points to `dist/`
- **Serve:** builds first (`dependsOn: ["build"]`), then runs `node dist/main.js`
- **No `"type": "module"`** in `package.json` — the app is CommonJS to match the compiled output
- **`@types/node`** is installed at the root workspace and referenced via `"types": ["node"]` in `tsconfig.json`

## Terraform Infra Structure

When infra is generated, it follows this layout:

```
infra/
  environments/
    staging/
      main.tf        ← calls ../../services with environment="staging", memory_size=128
      backend.tf     ← S3 state key (env-specific, do not move)
      providers.tf   ← AWS provider config
      variables.tf   ← aws_region variable
    production/
      main.tf        ← calls ../../services with environment="production", memory_size=256
      backend.tf
      providers.tf
      variables.tf
  services/
    main.tf          ← Lambda + API Gateway modules, parameterised by var.environment / var.memory_size
    variables.tf     ← declares environment, memory_size, timeout
```

- All service definitions (Lambda, API Gateway) live in `services/` — edit there, not in the environment directories.
- `environments/*/backend.tf`, `providers.tf`, and `variables.tf` are per-root-module Terraform boilerplate and must stay duplicated — this is the standard Terraform pattern.
- `title(var.environment)` is used for capitalised descriptions (e.g. `"My App - Staging"`).
- `project_name` is passed from the environment root modules into `services/` and then into the shared `libs/infra` modules — it is never hard-coded. Resource names are computed inside the shared modules as `${project_name}-${environment}-${app_name}`.

## Runtime Environment Variables

Every runnable (Lambda, Cloudflare Worker) **must** have `ENVIRONMENT` and `PROJECT_NAME` injected at deploy time. These two variables are the foundation for config loading and resource naming at runtime — apps must never hard-code either value.

### AWS Lambda

`ENVIRONMENT` and `PROJECT_NAME` are injected automatically by the shared `libs/infra/terraform/modules/aws/lambda` module — no app-level Terraform needed. They are merged last, so they cannot be accidentally overridden by caller-supplied `environment_variables`.

### Cloudflare Workers

The committed `wrangler.jsonc` must be **fork-agnostic** — no value that depends on a fork's `.env` (`PROJECT_NAME`, `URL`, or anything derived from them) belongs in the file. Such values are passed on the `wrangler deploy` CLI at deploy time so the shell resolves them from the root `.env`.

**Stays in `wrangler.jsonc`:**

- `compatibility_date`, `compatibility_flags`, `main`, `assets`, `observability`
- Static `vars` like `ENVIRONMENT: "staging"` (per-env block, hardcoded)
- Binding declarations (`kv_namespaces[].binding`, `hyperdrive[].binding`) and their terraform-managed `id` values — these are cloud-resource IDs, not env-derived

```jsonc
"env": {
  "preview":    { "vars": { "ENVIRONMENT": "staging" } },
  "staging":    { "vars": { "ENVIRONMENT": "staging" } },
  "production": { "vars": { "ENVIRONMENT": "production" } }
}
```

**Passed via the deploy CLI:**

| What                | CLI flag           | Example                                         |
| ------------------- | ------------------ | ----------------------------------------------- |
| Worker name         | `--name`           | `--name $PROJECT_NAME-staging-my-app`           |
| Runtime var         | `--var KEY:VALUE`  | `--var AUTH_BASE_URL:https://auth.staging.$URL` |
| Custom-domain route | `--domains <host>` | `--domains my-app.staging.$URL`                 |

Canonical `deploy:staging` shape:

```bash
npx wrangler deploy -e staging \
  --name $PROJECT_NAME-staging-my-app \
  --var PROJECT_NAME:$PROJECT_NAME \
  --var AUTH_BASE_URL:https://auth.staging.$URL \
  --domains my-app.staging.$URL
```

The shell evaluates `$PROJECT_NAME` and `$URL` from the root `.env` at deploy time. `wrangler.jsonc` itself contains no fork-specific text — copying the same file across forks works without edits.

**For local dev:** the top-level `"name"` field is the only name `wrangler dev` reads. Keep it as a static identifier (e.g. `"my-app"`), not env-namespaced. The deploy `--name` flag overrides it for actual deploys.

**For new generators** under `tools/generators/`:

- Do NOT read `PROJECT_NAME` or `URL` from `.env` at generate time for wrangler purposes.
- The `wrangler.jsonc__tmpl__` only interpolates `<%= name %>` (the app name) — no `<%= projectName %>`, no domain substitutions.
- The deploy commands assembled in `generator.ts` embed `$PROJECT_NAME-<env>-<appName>` and `staging.$URL` / `$URL` literally as shell strings.
- See `tools/generators/react-cloudflare-app/generator.ts` and `services/{auth,rest-api}/project.json` for canonical examples.

## Shared Terraform Modules (`libs/infra/terraform/modules`)

Every module in `libs/infra/terraform/modules` **requires** `project_name`, `app_name`, and `environment`. The module computes the resource name internally — callers must never construct or hard-code the name themselves.

| Module                  | Path                                                 | Resource named                                         |
| ----------------------- | ---------------------------------------------------- | ------------------------------------------------------ |
| `aws/lambda`            | `libs/infra/terraform/modules/aws/lambda`            | `${project_name}-${environment}-${app_name}`           |
| `aws/api-gateway`       | `libs/infra/terraform/modules/aws/api-gateway`       | `${project_name}-${environment}-${app_name}`           |
| `aws/dynamodb`          | `libs/infra/terraform/modules/aws/dynamodb`          | `${project_name}-${environment}-${app_name}`           |
| `cloudflare/kv`         | `libs/infra/terraform/modules/cloudflare/kv`         | `${project_name}-${environment}-${app_name}`           |
| `cloudflare/hyperdrive` | `libs/infra/terraform/modules/cloudflare/hyperdrive` | `${project_name}-${environment}-${app_name}`           |
| `neon/postgres`         | `libs/infra/terraform/modules/neon/postgres`         | `${project_name}-${environment}-${app_name}` (project) |

## Universal naming convention — `${project_name}-${environment}-${app_name}`

This is the **strict** naming convention for every cloud resource in the workspace. It applies to AWS resources (Lambda, API Gateway, DynamoDB, SSM paths), Cloudflare resources (Workers, KV namespaces, D1 databases), and any new resource type added later.

**Hard rules (must follow):**

1. **Shared Terraform modules** (`libs/infra/terraform/modules/*`): accept `project_name`, `app_name`, `environment` as input variables and compute the resource name internally. Never accept a pre-composed name string.

2. **Cloudflare Worker names**: passed at deploy time via `--name $PROJECT_NAME-<environment>-<app_name>` on the `wrangler deploy` CLI (see "Cloudflare Workers" under "Runtime Environment Variables" above for the full pattern). `env.<env>.name` in `wrangler.jsonc` is **omitted entirely** — keeping it there would bake the fork's `PROJECT_NAME` into the committed file. The top-level `"name"` stays as a bare static identifier used only by `wrangler dev`.

3. **SSM parameter paths**: `/${project_name}/${environment}/${service}/${secret}`. The environment is embedded in the path, so SSM references belong in environment overlay files only — never in `default.yaml`.

**Rules for new generators:**

When adding a new generator under `tools/generators/`, it **must**:

- For **AWS-deploying apps**: use the shared `libs/infra/terraform/modules/aws/*` modules — they handle naming for you. Never name AWS resources directly inside generator templates. If terraform modules need `PROJECT_NAME`, it's passed via `TF_VAR_project_name` from the Nx target; the generator doesn't need to read it.
- For **Cloudflare-deploying apps**:
  - The `wrangler.jsonc__tmpl__` template stays fork-agnostic — no `<%= projectName %>` substitution, no domain substitution, no `env.<env>.name`, no `env.<env>.route`. Only `<%= name %>` (the app name) is interpolated.
  - The deploy/deploy-dry-run commands in the generated `project.json` (built inside `generator.ts`) pass `--name $PROJECT_NAME-<env>-<appName>`, `--var KEY:VALUE` for env-derived runtime vars, and `--domains <host>` for custom-domain routes — all using literal `$PROJECT_NAME` / `$URL` shell variables so the deploy resolves them from `.env`.
  - If the app uses KV: use `libs/infra/terraform/modules/cloudflare/kv` and let it name the namespace.
  - Do **not** call helpers like `readProjectNameFromEnv()` or `readUrlFromEnv()` in `generator.ts` for wrangler purposes — those reads were removed in favor of deploy-time substitution. Reference: `tools/generators/react-cloudflare-app/generator.ts`.

**Rules for new shared modules:**

When adding a module to `libs/infra/terraform/modules`, it must accept `project_name`, `app_name`, and `environment` as input variables and compute its resource name as `${project_name}-${environment}-${app_name}`. Never accept a pre-composed name string.

### Useful Terraform targets

```bash
npx nx run <app>:tf-init-local       # init both envs without backend (for local validation)
npx nx run <app>:tf-validate         # validate both envs (runs tf-init-local first)
npx nx run <app>:tf-plan:staging     # plan staging
npx nx run <app>:deploy:staging      # init + plan + apply staging
```

## CI Preflight Checks

Every PR exercises non-destructive equivalents of the deploy chain so issues surface at review time instead of at post-merge deploy. CI runs three tiers in order:

| Tier | Targets                                                                                   | Needs cloud creds?                       | Purpose                                                                                 |
| ---- | ----------------------------------------------------------------------------------------- | ---------------------------------------- | --------------------------------------------------------------------------------------- |
| 1    | `lint`, `format`, `test`, `build`, `tf-fmt`, `tf-validate`, `db-check`, `db-schema-fresh` | No                                       | Static checks — fail fast, no secrets needed                                            |
| 2    | `tf-plan:staging`                                                                         | Yes (AWS + Cloudflare + Neon, read-only) | Catches Terraform errors, drift, `force_replace` markers                                |
| 3    | `deploy-dry-run:staging`                                                                  | Yes (Cloudflare token)                   | `wrangler deploy --dry-run` — catches wrangler.jsonc binding errors, bundle-size issues |

Per-project targets exposed by this pattern:

- **`db-check`** — runs `drizzle-kit check` for migration ordering / snapshot consistency. Exists on services using Drizzle (`services/auth`, `services/rest-api`).
- **`db-schema-fresh`** — runs `scripts/check-drizzle-schema-fresh.sh`, which executes `drizzle-kit generate` with a throwaway name and fails if it produces a new migration file (meaning the schema in `src/schema/*.ts` has uncommitted changes). Always cleans up the throwaway `.sql` and resets `migrations/meta/`. Same projects as `db-check`.
- **`deploy-dry-run`** — `wrangler deploy --dry-run` with the same flags as `deploy`. Exists on every project that ships a Worker (`services/auth`, `services/rest-api`, all `react-cloudflare-app`/`astro-cloudflare-app`-generated apps). Has `:staging` and `:production` configurations.

Generators emit `deploy-dry-run` automatically — when adding a new Cloudflare Worker generator, mirror the pattern.

## React (Vite + Tailwind) Apps

### Generating

```bash
npx nx generate tools:react-cloudflare-app <app-name>
```

Or use the `/generate-react-cloudflare-app` skill in Claude Code — it will prompt for all options, run the generator, verify the scaffold, and run lint/format/typecheck/test/build to confirm everything works — no manual steps required.

You will be prompted for:

| Prompt            | Description                                            | Default         |
| ----------------- | ------------------------------------------------------ | --------------- |
| Description       | Short description of the app                           | —               |
| Staging domain    | Custom domain for staging (e.g. `staging.example.com`) | blank (skipped) |
| Production domain | Custom domain for production (e.g. `example.com`)      | blank (skipped) |

The generator creates the full scaffold and configures `wrangler.jsonc` with `preview`, `staging`, and `production` Cloudflare environments. Custom domains are optional — leave blank and add them to `wrangler.jsonc` later.

### Structure

```
apps/<name>/
  src/
    app/                  ← React SPA (browser runtime)
      main.tsx
      App.tsx
      router.tsx
      routeTree.gen.ts    ← auto-generated by TanStack Router Vite plugin (do not edit)
      routes/__root.tsx
      routes/index.tsx
      routes/about.tsx
      components/nav/NavBar.tsx
      components/shared/  ← placeholder
      hooks/              ← placeholder
      providers/index.tsx
      services/api.ts
      types/api.ts
      styles/index.css    ← @import tailwindcss via libs/styles/globals.css
      vite-env.d.ts
    worker/               ← Hono API (Cloudflare Workers runtime)
      index.ts
      types.ts            ← shared Bindings and Variables types
      middleware/
        config.ts         ← loads config from CONFIG_KV on every request
      api/
        health.ts         ← GET /api/health
  tests/
    App.test.tsx
    test-setup.ts
  index.html
  vite.config.ts          ← Cloudflare + Tailwind v4 + React Vite plugins; Vitest config
  wrangler.jsonc          ← CF Workers config; preview/staging/production envs
  tsconfig.json
  tsconfig.app.json       ← browser/React code (src/app); DOM types
  tsconfig.worker.json    ← Worker code (src/worker); @cloudflare/workers-types, no DOM
  tsconfig.node.json
  tsconfig.test.json
  eslint.config.js
  .prettierignore         ← excludes routeTree.gen.ts from formatting checks
  package.json            ← workspace member; identity fields only
  .node-version
  project.json
```

Key details:

- **`src/app/`** — all React/browser code; compiled by Vite; `tsconfig.app.json` scopes to this directory only
- **`src/worker/`** — Hono API routes; runs in the Cloudflare Workers (workerd) runtime; `tsconfig.worker.json` uses `@cloudflare/workers-types` with no DOM lib
- **`@cloudflare/vite-plugin`** — wires Vite and Wrangler together; during `dev`, the React SPA gets full HMR while the Worker runs in the real workerd runtime simultaneously
- **`@tanstack/router-plugin`** — file-based routing; watches `src/app/routes/` and auto-generates `routeTree.gen.ts` on every `vite dev`/`vite build`; add routes by creating files, no need to edit `router.tsx`
- **Config middleware** — `src/worker/middleware/config.ts` loads the resolved config from `CONFIG_KV` on every request; available in route handlers via `c.var.config`; KV must be seeded before serving (`nx run <name>:seed-local-kv`, runs automatically before `dev`)
- **`/api/*`** requests are routed to the Worker via `run_worker_first: ["/api/*"]` in `wrangler.jsonc`; all other requests serve the SPA
- **Build output** — Vite outputs to `dist/client/` (SPA assets); `wrangler.jsonc` references `./dist/client` as the assets directory
- **`workers_dev: false`** is set on the `production` env to prevent the default `*.workers.dev` subdomain being active

### Dependency management

All Node/JS apps are part of the root npm workspace (`apps/*` is listed in root `package.json` `workspaces`). Shared deps (React, Vite, Tailwind, testing libs, Wrangler, etc.) live in the root `package.json` and are available to all apps via workspace hoisting.

An app's `package.json` only needs identity fields by default:

```json
{
  "name": "<app-name>",
  "private": true,
  "version": "0.0.0",
  "type": "module"
}
```

To add a dep shared across all apps, add it to the root:

```bash
npm install <package>           # runtime dep
npm install -D <package>        # dev dep
```

To add a dep specific to one app (or to override a root version), add it to that app's `package.json` only:

```bash
npm install <package> -w apps/<name>
```

### Local development

```bash
npx nx run <name>:dev
```

Starts Vite dev server with the `@cloudflare/vite-plugin`. React SPA runs at `http://localhost:5173` with full HMR. Hono API routes (e.g. `http://localhost:5173/api/health`) run in the real workerd runtime simultaneously — no second process needed.

#### Auth-scoped local dev (`local.staging.$URL:5175`)

SPAs that authenticate against the deployed staging auth service must run on a hostname inside the auth cookie's scope (`.staging.$URL`), not `localhost`. The cookie is set by `https://auth.staging.$URL` with `Domain=.staging.$URL`; a SPA at `localhost` is outside that scope and will never receive the session cookie — sign-in succeeds, then loops.

The `apps/web-app-portal` SPA's `vite.config.ts` binds dev to `local.staging.$URL:5175` instead. For this to work:

1. **Public DNS A record `local.staging.$URL → 127.0.0.1`** must exist on the apex's Cloudflare zone, proxy status **DNS only** (grey cloud). Provisioned in `/onboard` Step 2.8 — every developer with `dig` access then gets it automatically; no `/etc/hosts` editing.
2. **`URL` env var** must be set when running `nx run apps/web-app-portal:serve` (the serve target propagates it as `URL=$URL`). Either source `.env` (`set -a; . .env; set +a`) or rely on direnv.

Verify with `dig +short local.staging.$URL` → `127.0.0.1`.

### Deployment (Cloudflare Workers)

Deploys use `wrangler` via the `deploy` Nx target:

```bash
npx nx run <name>:deploy:preview    # preview URL on workers.dev
npx nx run <name>:deploy:staging
npx nx run <name>:deploy:production
```

`wrangler deploy` requires the `CLOUDFLARE_API_TOKEN` environment variable to be set. In CI, add it as a repository secret. Locally, either export it in your shell or use `wrangler login` for interactive auth.

The `wrangler.jsonc` defines three environments — `preview` (with `preview_urls: true` for version-specific Cloudflare URLs), `staging`, and `production`.

#### `CLOUDFLARE_ENV` and build/deploy matching

`CLOUDFLARE_ENV` is an official env var of `@cloudflare/vite-plugin`. At build time it tells the plugin which wrangler environment to select — this bakes env-specific settings (KV bindings, vars, etc.) into the generated `dist/.../wrangler.json` as `targetEnvironment`.

Each `build:<env>` configuration sets `CLOUDFLARE_ENV=<env>`, and the corresponding `deploy:<env>` uses `-e <env>`. **The two must always match** — wrangler validates at deploy time that the `-e` flag equals the `targetEnvironment` that was baked in during the build.

```
build:preview    → CLOUDFLARE_ENV=preview  → targetEnvironment: "preview"
deploy:preview   → -e preview              → ✓ matches
```

The `wrangler.jsonc` base (top-level) config is for local dev only — it does **not** need `kv_namespaces`. KV namespace IDs belong in the env-specific blocks (`preview`, `staging`, `production`) where they have real Cloudflare namespace IDs assigned.

## Python Dependencies

To add a dependency to a Python project, use `uv add` directly — do not create an Nx target for this:

```bash
cd apps/my-python-app
uv add <package>
```

Commit both `pyproject.toml` and `uv.lock`. The `requirements.txt` is generated by the `build` target (`uv export --no-dev --no-hashes --no-emit-project`) and is gitignored — never commit it.
