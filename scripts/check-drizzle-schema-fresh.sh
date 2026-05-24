#!/usr/bin/env bash
# Detects uncommitted drizzle schema changes by running `drizzle-kit generate`
# with a throwaway name. Run from a project root. Arg is the drizzle `out` dir
# (matches `out:` in the project's drizzle.config.ts) — required because the
# two drizzle services in this repo disagree (`schema/` vs `migrations/`).
set -euo pipefail

OUT_DIR="${1:?usage: check-drizzle-schema-fresh.sh <drizzle-out-dir>}"

if [ ! -d "$OUT_DIR" ]; then
  echo "No $OUT_DIR/ at $(pwd) — skipping."
  exit 0
fi

# Refuse to run if migrations/meta has staged or unstaged changes — the cleanup
# step calls `git checkout` on it and would clobber a contributor's WIP.
if ! git diff --quiet -- "$OUT_DIR/meta" 2>/dev/null \
   || ! git diff --cached --quiet -- "$OUT_DIR/meta" 2>/dev/null; then
  echo "ERROR: $OUT_DIR/meta has uncommitted changes; refusing to run (cleanup would discard them)."
  echo "Commit or stash $OUT_DIR/meta first, or run from a clean tree."
  exit 1
fi

TMPMARKER="__ci_drift_check__"
STDERR_LOG=$(mktemp)
BEFORE=$(find "$OUT_DIR" -maxdepth 1 -name '*.sql' -type f 2>/dev/null | wc -l | tr -d ' ')

cleanup() {
  find "$OUT_DIR" -maxdepth 1 -name "*${TMPMARKER}*" -delete 2>/dev/null || true
  git checkout -- "$OUT_DIR/meta" 2>/dev/null || true
  rm -f "$STDERR_LOG"
}
trap cleanup EXIT

# Capture exit code + stderr so a real drizzle-kit failure (broken TS, missing
# dep, bad alias) doesn't get masked as "in sync".
set +e
npx drizzle-kit generate --name="${TMPMARKER}" > /dev/null 2> "$STDERR_LOG"
GENERATE_EXIT=$?
set -e

AFTER=$(find "$OUT_DIR" -maxdepth 1 -name '*.sql' -type f 2>/dev/null | wc -l | tr -d ' ')

if [ "$GENERATE_EXIT" -ne 0 ] && [ "$BEFORE" -eq "$AFTER" ]; then
  echo "ERROR: drizzle-kit generate failed (exit $GENERATE_EXIT). Schema drift is undetermined."
  echo ''
  echo '--- drizzle-kit stderr ---'
  cat "$STDERR_LOG"
  exit "$GENERATE_EXIT"
fi

if [ "$BEFORE" -ne "$AFTER" ]; then
  echo "ERROR: schema in src/**/*.ts has uncommitted changes."
  echo "Run 'npx nx run $(basename "$(pwd)"):db-generate' locally and commit the new migration."
  exit 1
fi

echo "Schema is in sync with $OUT_DIR/ ($AFTER migration file(s))."
