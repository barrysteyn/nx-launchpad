#!/usr/bin/env bash
# Prints `true` or `false` to stdout based on `multitenancyEnabled` in
# services/auth/package.json. Used by deploy and deploy-dry-run targets
# to pass `--var MULTITENANCY_ENABLED:<value>` to wrangler.
# Run from services/auth (package.json must be in cwd).
set -euo pipefail
node -e "process.stdout.write(require('./package.json').multitenancyEnabled?'true':'false')"
