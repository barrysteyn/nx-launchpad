Set up the rest-api service for a fork of this repo. This **removes the shipped demo schemas, routes, migration, and demo-specific integration test** so the fork starts clean, then provisions the required cloud infrastructure (Neon Postgres + Cloudflare Hyperdrive), fills in `wrangler.jsonc` placeholders, deploys the worker (the deploy target runs Terraform, migrates the database, and pushes the worker in one shot), and enables the service in Nx.

Read `services/rest-api/README.md` before starting — it is the source of truth for the runtime contract.

Follow these steps in order.

## Step 1 — Check prerequisites

Verify the following are present in the root `.env` file with non-placeholder values:

- `PROJECT_NAME` (not `your-project-name`)
- `URL` (not `your-domain.com`)
- `CLOUDFLARE_API_TOKEN`
- `CLOUDFLARE_ACCOUNT_ID`
- `ENVIRONMENT` (set to `staging` or `production` — local development doesn't need this skill)

```bash
ENV_FILE="$(git rev-parse --show-toplevel)/.env"
[ -f "$ENV_FILE" ] || { echo "ERROR: $ENV_FILE not found — run /onboard first"; exit 1; }
set -a; . "$ENV_FILE"; set +a

for v in PROJECT_NAME URL CLOUDFLARE_API_TOKEN CLOUDFLARE_ACCOUNT_ID; do
  case "$(eval echo \$$v)" in
    ""|your-project-name|your-domain.com|your-api-token|your-account-id)
      echo "ERROR: $v is missing or still placeholder in .env"
      exit 1 ;;
  esac
done
```

If any are missing, tell the user exactly which one and halt. Do not proceed.

### Collect `NEON_ORG_ID` (lazy — only required for project-scoped keys)

`NEON_ORG_ID` is **optional**. It's only needed when `NEON_API_KEY` is project-scoped (Neon's API rejects `POST /projects` with HTTP 400 "org_id is required" in that case). Keys minted at the canonical URL in the next sub-step are organization-wide and don't need it. Skip if `/setup-auth-service` already ran on this fork — that skill collects the same value.

```bash
grep '^NEON_ORG_ID=' .env | grep -qvE '^NEON_ORG_ID=$|org-restless-silence-12345' && echo "already set, skipping" || echo "needs paste or skip"
```

If already set, print "NEON_ORG_ID already set in .env — skipping" and proceed. Otherwise, ask:

> "Do you have a `NEON_ORG_ID`? Most users mint organization-wide keys and DO NOT need this. Skip unless `tf-apply` later errors with `org_id is required`.
>
> Press Enter to skip, or paste your org id (format `org-<adjective>-<noun>-<digits>`, found at Neon Console → org switcher → Settings → General information)."

If they paste a value, append/replace in `.env` and mirror to GitHub Actions secrets — same pattern as `NEON_API_KEY` below. If they skip, proceed.

### Collect `NEON_API_KEY` (lazy — only at rest-api setup time)

The rest-api uses Neon Postgres, the same provider as the auth service. If `/setup-auth-service` has already run on this fork, this key is already in `.env` and synced to GitHub Actions — this check will be a no-op.

```bash
grep '^NEON_API_KEY=' .env | grep -qv 'your-api-key$' && echo "already set, skipping" || echo "needs paste"
```

If already set, print "NEON_API_KEY already set in .env — skipping" and proceed. Otherwise:

> "Your `NEON_API_KEY` is required to provision the Neon Postgres database for rest-api.
>
> 1. Sign in at <https://console.neon.tech> (free plan is fine for staging).
> 2. Go to **Account Settings → API Keys** (<https://console.neon.tech/app/settings/api-keys>).
> 3. Click **Create new API key**, name it `${PROJECT_NAME}-onboarding`, copy the value.
>
> Then open `.env` in your editor and add `NEON_API_KEY=<paste-here>` (or replace the placeholder if one exists). Save and close. Press Enter here when done."

After confirmation, verify:

```bash
grep '^NEON_API_KEY=' .env | grep -qv 'your-api-key$'
```

If still placeholder, halt and re-prompt. Once real, sync to GitHub Actions secrets so CI deploys can use it. Skip the push if the secret already exists:

```bash
REPO=$(git config --get remote.origin.url | sed -E 's|.*[:/]([^/]+/[^/.]+)(\.git)?$|\1|')

if gh api "/repos/$REPO/actions/secrets/NEON_API_KEY" --silent 2>/dev/null; then
  echo "NEON_API_KEY already set in GitHub Actions secrets — skipping push."
else
  echo "Pushing NEON_API_KEY to GitHub Actions secrets..."
  gh secret set NEON_API_KEY -R "$REPO" --body "$(grep '^NEON_API_KEY=' .env | cut -d= -f2-)"
fi
```

### Verify Terraform is installed

```bash
terraform version
```

If missing, direct the user to <https://developer.hashicorp.com/terraform/install> and halt.

## Step 2 — Remove demo material

`services/rest-api` ships with demo schemas, routes, a migration, and a demo-specific integration test that exercise the framework. The setup skill strips all of this so your fork starts clean. The framework itself, `tsconfig`s, `wrangler.jsonc`, infra, and the `tests/` folder (which will host your real integration tests later) are untouched. `src/api/_types.ts` is also kept — every rest-api fork needs that file's `AppEnv` type for its own routes.

Tell the user explicitly before deleting anything:

> "About to remove the rest-api demo material:
> • 5 demo schemas under `src/schema/` (audit-log, orgs, orgs-members, products, resources)
> • 6 demo route files under `src/api/` (audit-log, health-stats, products, resources, orgs/index, orgs/members) plus the demo `_helpers.ts`
> • All files under `migrations/` (folder stays for future generated migrations)
> • `tests/app.test.ts` (asserts on the demo `/api/resources` routes)
>
> Framework, configs, infra, and `src/api/_types.ts` are untouched. Proceeding..."

Then run (idempotent — `rm -f` and `rm -rf` are no-ops on missing paths, so re-running this skill is safe):

```bash
cd services/rest-api

# Demo schemas
rm -f src/schema/audit-log.ts \
      src/schema/orgs.ts \
      src/schema/orgs-members.ts \
      src/schema/products.ts \
      src/schema/resources.ts

# Demo routes (keep src/api/_types.ts — every fork needs the AppEnv type)
rm -f src/api/_helpers.ts \
      src/api/audit-log.ts \
      src/api/health-stats.ts \
      src/api/products.ts \
      src/api/resources.ts
rm -rf src/api/orgs

# Migrations (folder stays as an empty directory for future drizzle-kit output)
rm -f migrations/*

# Demo integration test — asserts on /api/resources which no longer exists
rm -f tests/app.test.ts

cd ../..
```

Verify the residual state matches expectation:

```bash
ls services/rest-api/src/schema/    # empty
ls services/rest-api/src/api/       # only _types.ts
ls services/rest-api/migrations/    # empty (or only .gitkeep if you added one earlier)
ls services/rest-api/tests/         # empty
```

If anything unexpected is present, surface the diff and ask the user to confirm before continuing.

## Step 3 — Confirm the target environment

Ask the user: "Which environment are you setting up — staging or production?"

Use their answer as `<env>` throughout the remaining steps.

## Step 4 — Provision infrastructure (Neon Postgres + Hyperdrive)

```bash
npx nx run services/rest-api:tf-apply:<env>
```

Wait for it to complete. Read the output and extract the Hyperdrive ID:

```bash
HYPERDRIVE_ID=$(terraform -chdir=services/rest-api/infra/environments/<env> output -raw hyperdrive_id)
echo "Hyperdrive ID: $HYPERDRIVE_ID"
```

If the apply fails with a Cloudflare permissions error, the API token is missing the `Hyperdrive:Edit` permission. Tell the user to update the token (Cloudflare dashboard → My Profile → API Tokens → edit the token) and re-run.

## Step 5 — Substitute placeholders in `wrangler.jsonc`

`services/rest-api/wrangler.jsonc` ships with four placeholder forms that this step replaces:

| Placeholder | Where it appears | Replaced with | Scope |
|---|---|---|---|
| `placeholder-project-name` | `env.<env>.name` | `$PROJECT_NAME` | Global — same in both env blocks |
| `placeholder-domain` | `env.<env>.vars.AUTH_BASE_URL` **and** `env.<env>.route.pattern` (`rest-api.staging.placeholder-domain` / `rest-api.placeholder-domain`) | `$URL` | Global — same in both env blocks |
| `0000000000000000000000000000000000` (KV `id`) | `env.<env>.kv_namespaces[].id` | `${PROJECT_NAME}-<env>-config` namespace ID | Per-env — both blocks filled eagerly so a later setup of the other env is a no-op |
| `0000000000000000000000000000000000` (Hyperdrive `id`) | `env.<env>.hyperdrive[].id` | `hyperdrive_id` from Terraform output | Per-env — only the env being set up is touched |

The `env.<env>.route.pattern` block exists so `wrangler deploy` has a target — without it, the worker deploys with "No deploy targets" and is unreachable (top-level `workers_dev: false` disables the default `*.workers.dev` URL). It mirrors the pattern used by `services/auth/wrangler.jsonc`.

### 5.1 — Replace global string placeholders

Both `placeholder-project-name` and `placeholder-domain` are identical strings in both env blocks (and within each block `placeholder-domain` appears in both `AUTH_BASE_URL` and `route.pattern`), so `sed -i` with the `g` flag is safe across all occurrences and re-run-idempotent (no-op once gone).

```bash
URL=$(grep '^URL=' .env | cut -d= -f2- | tr -d '\r')
PROJECT_NAME=$(grep '^PROJECT_NAME=' .env | cut -d= -f2- | tr -d '\r')

sed -i.bak "s|placeholder-domain|$URL|g" services/rest-api/wrangler.jsonc
sed -i.bak "s|placeholder-project-name|$PROJECT_NAME|g" services/rest-api/wrangler.jsonc
rm services/rest-api/wrangler.jsonc.bak
```

### 5.2 — Resolve the existing CONFIG_KV namespace IDs

The `${PROJECT_NAME}-staging-config` and `${PROJECT_NAME}-production-config` KV namespaces were created by `/onboard` (`config:deploy-config:staging` / `:production`). Look them up:

```bash
KV_LIST=$(npx wrangler kv namespace list 2>/dev/null)
STAGING_KV_ID=$(echo "$KV_LIST" | jq -r --arg t "${PROJECT_NAME}-staging-config" '.[] | select(.title == $t) | .id')
PRODUCTION_KV_ID=$(echo "$KV_LIST" | jq -r --arg t "${PROJECT_NAME}-production-config" '.[] | select(.title == $t) | .id')

[ -n "$STAGING_KV_ID" ]    || { echo "ERROR: ${PROJECT_NAME}-staging-config KV namespace missing — run /onboard first"; exit 1; }
[ -n "$PRODUCTION_KV_ID" ] || { echo "ERROR: ${PROJECT_NAME}-production-config KV namespace missing — run /onboard first"; exit 1; }

echo "Staging    KV ID: $STAGING_KV_ID"
echo "Production KV ID: $PRODUCTION_KV_ID"
```

### 5.3 — Write the env-scoped IDs

Both the KV `id` and the Hyperdrive `id` appear as the literal string `0000000000000000000000000000000000` in both env blocks. Because the two env blocks are otherwise distinguishable by name (`"staging": { ... }` / `"production": { ... }`), use the **Edit tool** with enough surrounding context to disambiguate — do NOT global-sed across all four occurrences.

For each env (`<env>` you are setting up plus the other one for KV only), open `services/rest-api/wrangler.jsonc` with Read and use Edit to replace:

1. The KV `id` line inside `env.<env>` from `0000…0` → the env-matching `$STAGING_KV_ID` or `$PRODUCTION_KV_ID`.
2. The Hyperdrive `id` line inside the env you're setting up (and only that one) from `0000…0` → `$HYPERDRIVE_ID`.

Concretely: for staging setup, fill staging KV, production KV, and staging Hyperdrive. Production Hyperdrive stays `0000…0` until a future production run of this skill.

After the edits, verify no placeholders remain *for the env you set up*:

```bash
# Should produce empty output for the env being set up. The other env's
# Hyperdrive `id` may still be 0000…0 — that's fine, it'll be filled by
# the next run.
grep -n 'placeholder-\|placeholder-domain\|placeholder-project-name' services/rest-api/wrangler.jsonc
```

## Step 6 — Deploy

```bash
npx nx run services/rest-api:deploy:<env>
```

This single target runs the full pipeline:

1. `terraform init` + `terraform apply` (idempotent — picks up the existing state)
2. `drizzle-kit migrate` against the freshly-resolved Neon `connection_uri` (no-op on a fresh fork after Step 2 — the `migrations/` folder is empty)
3. `wrangler deploy -e <env> --var PROJECT_NAME:$PROJECT_NAME`

If migrate fails with `permission denied`, check that the Neon role has `CREATE` on the database (it should by default — Neon roles are project-owner level). If wrangler deploy fails with `kv_namespace.id is invalid`, the placeholder replacement in Step 5 didn't land — re-read `wrangler.jsonc` and confirm both env blocks have real IDs.

## Step 7 — Enable the service in Nx

Remove `services/rest-api` from `.nxignore` at the repo root. Once removed, Nx will include rest-api in `nx affected` runs and CI pipelines.

```bash
sed -i.bak '/^services\/rest-api$/d' .nxignore && rm .nxignore.bak
grep -q '^services/rest-api$' .nxignore && { echo "ERROR: failed to remove rest-api from .nxignore"; exit 1; } || echo "rest-api enabled in Nx"
```

## Step 8 — Verify

Run these against the deployed worker. Replace `<env-prefix>` with `staging.` for staging and empty for production.

1. `curl https://rest-api.<env-prefix>$URL/api/health/live` — should return `{"status":"live"}`
2. `curl https://rest-api.<env-prefix>$URL/api/health/ready` — should return `{"status":"ready"}` (this hits Postgres via Hyperdrive)
3. `curl https://rest-api.<env-prefix>$URL/api/api-discovery/endpoints` — should return `401` (auth required); proves the worker is up and auth is wired

If `/api/health/ready` returns `{"status":"not-ready", ...}`, the Hyperdrive binding isn't reaching Neon. Most common cause: the Hyperdrive `id` in `wrangler.jsonc` doesn't match the Terraform-managed Hyperdrive config (re-check Step 5.3).

If all three pass, the rest-api is live. Tell the user setup is complete and point them to `services/rest-api/README.md` for next steps (adding routes and schemas).

## Conventions

- Never commit `.env`.
- Never store secrets in `wrangler.jsonc`.
- The demo-removal step (Step 2) is destructive but idempotent — re-running on an already-clean fork is a no-op (the `rm -f` and `rm -rf` calls silently skip missing paths).
- If the user is setting up production after staging, repeat from Step 3 with `production` as the environment. Step 2 will be a no-op on the second run because the demos are already gone. The skill is fully idempotent — re-running it on an already-set-up env is safe.
