Set up the local dev environment for an already-onboarded fork: installs Homebrew, Volta + Node, uv, Maven, optional Java 21, cloud CLIs (gh/aws/terraform/jq), local Postgres 18 (used by `services/rest-api`), npm modules + husky hooks, VSCode extensions, and configures repo-local git settings.

This is the contributor-only setup. For a fresh fork that still needs cloud provisioning, run `/onboard` instead — `/onboard` calls this skill as its first step.

Follow these steps in order.

## Step 1 — Ask about Java

**Do not ask the user about `ONBOARD_AUTO`.** Determine it directly from `.env` by running this bash command (yourself, no prompt):

```bash
AUTO=$(grep -E '^ONBOARD_AUTO=' .env 2>/dev/null | cut -d= -f2-)
echo "ONBOARD_AUTO=$AUTO"
```

- **If `$AUTO` equals `true`**: skip the Java question entirely. Treat the answer as "no Java" and proceed to Step 2 without asking. Do not surface this decision to the user.

- **Otherwise (any other value, including empty/missing)**: ask the user:

  > "Install Java 21 (Temurin) now? It's only needed if you'll be working with JVM apps in this workspace. You can re-run `/dev-onboard` later if you change your mind. [y/N]"

Remember the answer for Step 2 — inline it on the `bash scripts/setup.sh` command if they said yes (or skip if auto/no).

## Step 2 — Run the install script

Run:

- If the user answered **yes** in Step 1: `INSTALL_JAVA=true bash scripts/setup.sh`
- If the user answered **no** (default): `bash scripts/setup.sh`

Watch for errors. If any of these fail (Homebrew install, Volta install, brew formula install, npm ci), halt and report the exact error to the user — most failures here need manual investigation.

After the script completes, confirm by checking that key tools are on PATH:

```bash
command -v volta && command -v node && command -v uv && command -v gh && command -v terraform && command -v aws
```

If any return empty, the user likely needs to open a new terminal for PATH changes to take effect. Tell them to open a new terminal and re-run `/dev-onboard`.

## Step 3 — Local Postgres (for `services/rest-api`)

The setup script installs `postgresql@18` and starts the brew service. Verify both are healthy and that the root `.env` has the Hyperdrive local-connection-string entry that `wrangler dev` reads when running rest-api locally.

### 3.1 — Confirm `postgresql@18` is running

```bash
brew services list 2>/dev/null | grep -E '^postgresql@18\s+started' >/dev/null \
  && echo "postgresql@18 is running" \
  || { echo "postgresql@18 is NOT running — attempting to start..."; brew services start postgresql@18; }
```

If `brew services start postgresql@18` still fails after this, halt and ask the user to run `brew doctor` — most failures here are stale Homebrew state.

Then prove the server is reachable from a `psql` client (the rest-api's `db-setup-local` Nx target uses this exact handshake):

```bash
psql -h localhost -U "$(whoami)" -d postgres -tAc 'select 1' 2>&1
```

Expected output: `1`. If it errors with `role "<whoami>" does not exist`, the user's macOS account isn't a Postgres superuser yet — typical on a brand-new install. Run:

```bash
/opt/homebrew/opt/postgresql@18/bin/createuser -s "$(whoami)"
```

…and retry the `psql` command. If it still fails, halt and surface the exact error.

### 3.2 — Add the Hyperdrive local connection string to `.env`

The rest-api worker reads `WRANGLER_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE` to know which DB to connect to locally. Add it if missing — bake the user's actual username into the value (literal substitution, not `$USER`, because `.env` doesn't expand shell variables):

```bash
USERNAME="$(whoami)"
LINE="WRANGLER_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE=postgres://${USERNAME}@localhost:5432/rest_api_local"

if grep -q '^WRANGLER_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE=' .env; then
  echo "WRANGLER_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE already set in .env — skipping"
else
  echo "$LINE" >> .env
  echo "Appended $LINE to .env"
fi
```

The rest-api service is opt-in (listed in `.nxignore`). Adding this line now is harmless if the user never enables rest-api, and it means a future `/setup-rest-api-service` or local-only `npx nx run services/rest-api:dev` works without any extra `.env` editing.

## Step 4 — Configure repo-local git settings

These settings are project conventions and are set automatically (no prompt). They are repo-local, not global, so other repos on the user's machine are not affected.

```bash
git config pull.rebase true
git config push.autoSetupRemote true
# Force-update local moving tags (staging, production) on every fetch — otherwise
# `git fetch` rejects them with "would clobber existing tag" once CI advances them.
git config --add remote.origin.fetch '+refs/tags/*:refs/tags/*'
git config remote.origin.pruneTags true
```

Confirm by reading them back:

```bash
git config --get pull.rebase
git config --get push.autoSetupRemote
git config --get-all remote.origin.fetch
git config --get remote.origin.pruneTags
```

The first two should output `true`. The third should include the line `+refs/tags/*:refs/tags/*`. The fourth should output `true`.

## Step 5 — Set git user.name / user.email if missing

Check whether they're already set (either repo-locally or globally):

```bash
git config user.name
git config user.email
```

If `git config user.name` returns empty, ask:

> "Your git `user.name` is not set in this repo. What should it be? (e.g. 'Jane Doe')"

Set repo-locally:

```bash
git config user.name "<answer>"
```

If `git config user.email` returns empty, ask:

> "Your git `user.email` is not set in this repo. What should it be? (e.g. 'jane@example.com')"

Set repo-locally:

```bash
git config user.email "<answer>"
```

If both were already set, skip this step entirely (no prompt).

## Step 6 — Done

Print:

> "Dev environment ready. If `volta` / `node` / `gh` aren't found in your shell, open a new terminal so PATH changes take effect.
>
> Next steps:
> • If this is a fresh fork: run `/onboard` to provision staging cloud resources.
> • Otherwise: you're ready to work — see the README for what to do next."
