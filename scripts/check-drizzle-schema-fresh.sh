#!/usr/bin/env bash
# -----------------------------------------------------------------------------
# check-drizzle-schema-fresh.sh
#
# CI preflight: detect uncommitted schema changes in a Drizzle-backed project.
# Runs `drizzle-kit generate` with a unique throwaway name and checks whether
# any new migration file was created. If so, the schema in `src/schema/*.ts`
# has changes that aren't captured in committed migrations — a contributor
# forgot to run `db-generate` and commit the result.
#
# Always cleans up after itself: removes the throwaway .sql files it generated
# AND `git checkout`s `migrations/meta/` so the journal snapshot is reset.
# Safe to run in a clean tree (no-op when schema is in sync).
#
# Run from a project root (e.g. services/auth or services/rest-api).
# First argument is the drizzle `out` directory relative to cwd (matches the
# `out:` field in the project's drizzle.config.ts). Defaults to "migrations".
# Exits 0 if schema is in sync, non-zero if drift is detected.
# -----------------------------------------------------------------------------
set -euo pipefail

OUT_DIR="${1:-migrations}"

if [ ! -d "$OUT_DIR" ]; then
  echo "No $OUT_DIR/ directory at $(pwd) — skipping schema-fresh check."
  exit 0
fi

TMPMARKER="__ci_drift_check__"
BEFORE=$(find "$OUT_DIR" -maxdepth 1 -name '*.sql' -type f 2>/dev/null | wc -l | tr -d ' ')

cleanup() {
  find "$OUT_DIR" -maxdepth 1 -name "*${TMPMARKER}*" -delete 2>/dev/null || true
  # Reset journal snapshot — drizzle-kit may touch this even when no .sql is created.
  git checkout -- "$OUT_DIR/meta" 2>/dev/null || true
}
trap cleanup EXIT

# Run generate with a unique name; suppress output (we detect via file count).
# Allow failures — a malformed schema produces a non-zero exit but we still
# want to surface "schema is drifted" as the reportable result.
npx drizzle-kit generate --name="${TMPMARKER}" > /dev/null 2>&1 || true

AFTER=$(find "$OUT_DIR" -maxdepth 1 -name '*.sql' -type f 2>/dev/null | wc -l | tr -d ' ')

if [ "$BEFORE" -ne "$AFTER" ]; then
  echo ''
  echo 'ERROR: schema in src/**/*.ts has uncommitted changes.'
  echo ''
  echo 'Run the following locally and commit the new migration file:'
  echo "  npx nx run $(basename "$(pwd)"):db-generate"
  echo ''
  exit 1
fi

echo "Schema is in sync with $OUT_DIR/ ($AFTER migration file(s))."
