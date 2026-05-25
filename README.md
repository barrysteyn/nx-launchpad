# NxLaunchpad

[![NX](https://img.shields.io/badge/NX-143055?style=flat&logo=nx&logoColor=white)](https://nx.dev)
![Terraform](https://img.shields.io/badge/terraform-7B42BC?style=flat&logo=terraform&logoColor=white)
[![AWS](https://img.shields.io/badge/AWS-FF9900?style=flat&logo=amazonwebservices&logoColor=white)](https://aws.amazon.com/)
[![Cloudflare Wrangler](https://img.shields.io/badge/Wrangler-F38020?style=flat&logo=cloudflare&logoColor=white)](https://developers.cloudflare.com/workers/wrangler/)
[![Commitizen friendly](https://img.shields.io/badge/commitizen-friendly-brightgreen.svg)](http://commitizen.github.io/cz-cli/)

A production-ready [Nx](https://nx.dev) monorepo for shipping apps to AWS Lambda or Cloudflare Workers — fork it once, customise it, and ship without writing any of the infrastructure or CI plumbing yourself.

---

> [!IMPORTANT]
>
> ### One-Time Setup — Delete This Section When Done
>
> **Recommended (macOS only):** run `/onboard` in Claude Code from the repo root. The skill installs dev tooling, verifies prerequisites, deploys staging config, optionally generates a static site, and offers to enable services. If you're a contributor joining an already-onboarded fork, run `/dev-onboard` instead — it only sets up the local dev environment (tooling install + git config + husky).
>
> Without Claude Code, complete each step below after forking this repo, then **delete this entire callout block** before your first real commit.
>
> - [ ] **Bootstrap dev tooling**: `bash scripts/setup.sh` (set `INSTALL_JAVA=true` if you need Java)
> - [ ] **Bootstrap Terraform remote state** — create an S3 bucket for Terraform state in your AWS account (one-time per account):
>   ```bash
>   aws s3api create-bucket --bucket your-bucket-name --region us-east-1
>   aws s3api put-bucket-versioning --bucket your-bucket-name \
>     --versioning-configuration Status=Enabled
>   ```
>   Replace the `<placeholder-bucket>` value in `libs/infra/terraform/backend.hcl` with your new bucket name. The file is committed but protected from upstream overwrites by a `merge=ours` rule in `.gitattributes` (registered automatically by `scripts/setup.sh`). `/onboard` Step 2.5 handles this automatically.
> - [ ] **Add to your root `.env` file** (copy from `.env.example`):
>   ```bash
>   PROJECT_NAME=your-project-name      # namespaces all AWS + Cloudflare resources — choose a short unique name
>   URL=example.com                     # Used as the A domain for the project
>   ENVIRONMENT=development             # always development in .env — CI/CD sets this to staging/production automatically
>   AWS_PROFILE=your-aws-profile        # local dev only — selects the AWS credentials profile to use
>   AWS_REGION=us-east-1                # AWS region for DynamoDB, SSM, and Lambda
>   CLOUDFLARE_API_TOKEN=your-api-token
>   CLOUDFLARE_ACCOUNT_ID=your-account-id  # Cloudflare dashboard → right-hand sidebar
>   ```
>   Your Cloudflare API token needs Account-scoped permissions: `Workers Scripts: Edit`, `Workers KV Storage: Edit`, and `D1: Edit` (the last only if you opt into auth). Add Zone-scoped `Workers Routes: Edit` and `DNS: Edit` only if using custom domains.
> - [ ] **Add to GitHub Secrets and Variables** (Settings → Secrets and variables → Actions):
>
>   | Name                    | Type     |
>   | ----------------------- | -------- |
>   | `AWS_ACCESS_KEY_ID`     | Secret   |
>   | `AWS_SECRET_ACCESS_KEY` | Secret   |
>   | `CLOUDFLARE_API_TOKEN`  | Secret   |
>   | `CLOUDFLARE_ACCOUNT_ID` | Secret   |
>   | `PROJECT_NAME`          | Variable |
>   | `URL`                   | Variable |
>
> - [ ] **Deploy config to staging and production** — this runs Terraform to create the shared Cloudflare KV namespaces and DynamoDB tables that every app binds to for config:
>   ```bash
>   npx nx run config:deploy-config:staging
>   npx nx run config:deploy-config:production
>   ```
>   Complete the `.env` and GitHub Secrets steps above before running these. Each command applies Terraform (creating the KV namespace + DynamoDB table) and seeds it with your resolved config.
> - [ ] **Hardcode the KV namespace IDs** — after the deploys above succeed, run:
>   ```bash
>   npx wrangler kv namespace list
>   ```
>   Note the IDs for `${PROJECT_NAME}-staging-config` and `${PROJECT_NAME}-production-config`, then update the `env.staging.kv_namespaces[0].id` and `env.production.kv_namespaces[0].id` fields in every `wrangler.jsonc` (apps, services, and the generator templates under `tools/generators/*/files/wrangler.jsonc__tmpl__`).
> - [ ] **Set up repo-local git config**:
>   ```bash
>   git config pull.rebase true
>   git config push.autoSetupRemote true
>   # Allow `git fetch` to overwrite the moving `staging` / `production` tags that
>   # CI advances on every release — otherwise fetches fail with "would clobber".
>   git config --add remote.origin.fetch '+refs/tags/*:refs/tags/*'
>   git config remote.origin.pruneTags true
>   git config user.name "Your Name"
>   git config user.email "you@example.com"
>   ```
> - [ ] **(Optional) Enable branch protection on `main`** — in _Settings → Branches → Branch protection rules_, add a rule for `main` and enable **"Require branches to be up to date before merging"**. Requires a paid GitHub plan for private repos.

---

## Environments

Three environments run across every project:

- **`development`** — your local machine.
- **`staging`** — auto-deployed by CI on every push to `main`.
- **`production`** — deployed manually via the **Manual Deploy** workflow in the Actions tab.

Cloudflare-only apps and services also support a **preview** mode: a per-version `*.workers.dev` URL that runs against the staging config blob — useful for sharing in-progress work without touching the real staging URL.

## Onboard

```
/onboard            # fresh fork — full setup
/dev-onboard        # contributor joining an already-onboarded fork
```

Both are Claude Code skills. Without Claude Code, follow the One-Time Setup checklist below.

---

## Generate an App

```
/generate-astro-cloudflare-app    # static Astro site on Cloudflare Workers
/generate-react-cloudflare-app    # React + Hono SPA on Cloudflare Workers
/generate-node-app                # AWS Lambda (TypeScript)
/generate-python-app              # AWS Lambda (Python uv)
```

Each generator scaffolds the app, optional Terraform infra, and the standard Nx targets: `lint`, `format`, `test`, `build`, `dev`, `deploy:staging`, `deploy:production`.

---

## Enable a Service

Services in `services/` are opt-in (listed in `.nxignore`). Setup is one command:

```
/setup-auth-service           # JWT auth on Neon Postgres via Hyperdrive
/setup-rest-api-service       # auto-mounting REST API + Drizzle + Neon
```

| Service             | What it is                                                      | Docs                                  |
| ------------------- | --------------------------------------------------------------- | ------------------------------------- |
| `services/auth`     | better-auth — sign-up, login, magic links, API keys, JWKS       | [README](services/auth/README.md)     |
| `services/rest-api` | Hono REST API with file-system routing + Drizzle CRUD generator | [README](services/rest-api/README.md) |

---

## Day-to-Day

```bash
npx nx run <project>:dev                    # local dev server
npx nx run <project>:test                   # vitest / pytest
npx nx run <project>:typecheck              # tsc
npx nx run <project>:deploy:staging         # ad-hoc deploy
```

CI auto-deploys affected projects to staging on every push to `main`. Production deploys are intentionally manual — run the **Manual Deploy** workflow from the Actions tab. See [DEPLOYMENTS](docs/DEPLOYMENTS.md) for the full pipeline.

---

## Reference

- **Naming convention** — every cloud resource is `${PROJECT_NAME}-${environment}-${app_name}`. Set `PROJECT_NAME` once in `.env`; Terraform modules and generator templates read from there. Full rules: [CLAUDE.md](CLAUDE.md).
- **Shared libraries:**
  - [`libs/utils/`](libs/utils/README.md) — logger, secrets, email
  - [`config/`](config/README.md) + [`libs/config-loader/`](libs/config-loader/README.md) — YAML config + SSM secrets, pushed to DynamoDB / Cloudflare KV
  - `libs/auth/` — browser auth client factory + Hono JWT middleware ([docs](services/auth/README.md))
- **Generators** — all under [`tools/generators/`](tools/generators/).
