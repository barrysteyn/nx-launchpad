# Deployments

Two workflows split the deploy surface — staging is automatic, production is intentional.

## Automatic: staging

`.github/workflows/staging-auto-deploy.yml` runs on every push to `main`. It:

1. Computes affected projects via `nx affected`.
2. Finds the originating PR (so the deploy result lands as a PR comment).
3. For each affected project: `terraform apply` → `drizzle-kit migrate` (Drizzle services only — `services/auth`, `services/rest-api`) → `wrangler deploy`. Plus `config:deploy-config` if `config` was affected.

Pushes to the PR (i.e. while the PR is open against `main`) also trigger the workflow so it shows up in the PR's Checks tab — but the `deploy` job itself is gated to push events, so PRs don't actually deploy anything.

## Manual: staging or production

`.github/workflows/manual-deploy.yml` runs via **Actions → Manual Deploy → Run workflow**. Inputs:

| Input         | Required | What                                                                  |
| ------------- | -------- | --------------------------------------------------------------------- |
| `environment` | Yes      | `staging` or `production`.                                            |
| `app`         | No       | Single app/project name. Leave blank to deploy all affected projects. |

This is the **only** path to production — there is no `push: production` auto-trigger. Use it for:

- Deploying to production after a successful staging deploy.
- Re-deploying a single app (e.g. after a `package.json` dep bump, which `nx affected` doesn't see).
- Recovering a broken environment ("force redeploy this one app").

## Local ad-hoc deploys

For one-off testing without going through CI:

```bash
npx nx run <project>:deploy:staging
npx nx run <project>:deploy:production
```

Requires the same secrets (`CLOUDFLARE_API_TOKEN`, `AWS_ACCESS_KEY_ID`, `NEON_API_KEY`, …) to be set in your local shell or in `.env`. Less safe than the Manual Deploy workflow (no audit trail, no environment protection rules); prefer the workflow for production.

## PR preflight (no actual deploy)

Before the deploy chain ever runs in earnest, `.github/workflows/ci-lint_build_test.yml` exercises non-destructive equivalents on every PR:

- Tier 1: `lint`, `format`, `test`, `build`, `tf-fmt`, `tf-validate`, `db-check`, `db-schema-fresh`.
- Tier 2: `tf-plan:staging` against the real cloud state (read-only).
- Tier 3: `wrangler deploy --dry-run -e staging`.

Failures here block the PR before staging ever sees the change. See [CLAUDE.md → CI Preflight Checks](../CLAUDE.md#ci-preflight-checks) for the full target table.
