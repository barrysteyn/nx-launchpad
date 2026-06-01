#!/usr/bin/env bash
# verify-local-dev.sh — End-to-end check that the local-dev auth flow works
# on this fork. Runs from repo root. Sources .env for URL/PROJECT_NAME.
#
# Phases:
#   1. Pre-flight   — .env, DNS, auth reachable
#   2. Static       — typecheck + drizzle check
#   3. CORS         — preflight from local SPA origin
#   4. Local SPA    — boot vite + curl /, /api/health
#   5. Cookie scope — (optional) verify Domain= on Set-Cookie
#
# Exit 0 on success, non-zero on first failure (with diagnostic).
#
# Optional env vars:
#   TEST_AUTH_EMAIL, TEST_AUTH_PASSWORD — enable Phase 5 cookie check
#   SKIP_STATIC=1                       — skip Phase 2 (typecheck) if already done
#
# NOTE: Phase 4 expects apps/web-app-portal/ to exist (the consumer SPA
# this template assumes you'll generate). On a fresh upstream clone where
# no consumer SPA exists yet, Phase 4 will fail loudly — re-run after
# generating an SPA and wiring it to auth (see /onboard + CLAUDE.md).

set -euo pipefail

cd "$(git rev-parse --show-toplevel)"

# Colors only when stdout is a TTY
if [ -t 1 ]; then
  G='\033[32m'; R='\033[31m'; Y='\033[33m'; B='\033[1m'; X='\033[0m'
else
  G=''; R=''; Y=''; B=''; X=''
fi

pass() { printf "  ${G}✓${X} %s\n" "$1"; }
fail() { printf "  ${R}✗${X} %s\n" "$1"; exit 1; }
skip() { printf "  ${Y}↷${X} %s\n" "$1"; }
phase() { printf "\n${B}==> %s${X}\n" "$1"; }

# ─── Phase 1: pre-flight ─────────────────────────────────────────────────
phase "Phase 1 — Pre-flight"

[ -f .env ] || fail ".env not found at repo root"
set -a; . ./.env; set +a
[ -n "${URL:-}" ] || fail ".env missing URL"
[ -n "${PROJECT_NAME:-}" ] || fail ".env missing PROJECT_NAME"
pass ".env sourced (URL=$URL, PROJECT_NAME=$PROJECT_NAME)"

dns_result=$(dig +short "local.staging.$URL")
if [ "$dns_result" = "127.0.0.1" ]; then
  pass "DNS: local.staging.$URL → 127.0.0.1"
else
  printf "  ${R}✗${X} DNS: local.staging.$URL did not resolve to 127.0.0.1 (got: '%s')\n" "$dns_result"
  printf "       Create a Cloudflare A record:\n"
  printf "         Name: local.staging\n"
  printf "         Type: A\n"
  printf "         IPv4: 127.0.0.1\n"
  printf "         Proxy status: DNS only (grey cloud)\n"
  exit 1
fi

jwks_code=$(curl -s -o /dev/null -w "%{http_code}" "https://auth.staging.$URL/.well-known/jwks.json")
if [ "$jwks_code" = "200" ]; then
  pass "Auth service reachable: https://auth.staging.$URL/.well-known/jwks.json (200)"
else
  fail "Auth service not reachable (https://auth.staging.$URL/.well-known/jwks.json returned $jwks_code). Run /setup-auth-service or check the deploy."
fi

# ─── Phase 2: static checks ──────────────────────────────────────────────
if [ "${SKIP_STATIC:-0}" = "1" ]; then
  phase "Phase 2 — Static checks (SKIPPED via SKIP_STATIC=1)"
else
  phase "Phase 2 — Static checks"

  ( cd services/auth && npx tsc --noEmit -p tsconfig.worker.json ) \
    && pass "services/auth worker typecheck" \
    || fail "services/auth worker typecheck"

  ( cd services/auth && npx tsc --noEmit -p tsconfig.app.json ) \
    && pass "services/auth SPA typecheck" \
    || fail "services/auth SPA typecheck"

  ( cd services/auth && npx drizzle-kit check >/dev/null 2>&1 ) \
    && pass "services/auth drizzle migrations consistent" \
    || fail "services/auth drizzle-kit check"

  ( cd apps/web-app-portal && npx tsc --noEmit -p tsconfig.app.json && npx tsc --noEmit -p tsconfig.worker.json ) \
    && pass "apps/web-app-portal typecheck (app + worker)" \
    || fail "apps/web-app-portal typecheck"

  ( cd apps/web-app-portal && npx vitest run >/dev/null 2>&1 ) \
    && pass "apps/web-app-portal vitest" \
    || fail "apps/web-app-portal vitest"
fi

# ─── Phase 3: CORS preflight ─────────────────────────────────────────────
phase "Phase 3 — CORS preflight from local SPA origin"

cors_headers=$(curl -s -i -X OPTIONS "https://auth.staging.$URL/api/auth/get-session" \
  -H "Origin: http://local.staging.$URL:5175" \
  -H "Access-Control-Request-Method: GET" \
  -H "Access-Control-Request-Headers: content-type" | tr -d '\r')

if echo "$cors_headers" | grep -qi -F "access-control-allow-origin: http://local.staging.$URL:5175"; then
  pass "Access-Control-Allow-Origin: http://local.staging.$URL:5175"
else
  printf "  ${R}✗${X} CORS preflight didn't allow http://local.staging.$URL:5175\n"
  printf "       Check that TRUSTED_ORIGINS in services/auth/wrangler.jsonc includes the local origin.\n"
  printf "       Got headers:\n"
  echo "$cors_headers" | grep -i "^access-control" | sed 's/^/         /'
  exit 1
fi

if echo "$cors_headers" | grep -qi "access-control-allow-credentials: true"; then
  pass "Access-Control-Allow-Credentials: true (cookies allowed)"
else
  fail "Missing Access-Control-Allow-Credentials: true"
fi

# ─── Phase 4: local SPA ──────────────────────────────────────────────────
phase "Phase 4 — Local SPA boot + smoke"

npx nx run apps/web-app-portal:seed-local-kv >/dev/null 2>&1 \
  && pass "seed-local-kv populated CONFIG_KV" \
  || fail "seed-local-kv failed (config-loader chain broken)"

vite_log=$(mktemp)
(
  cd apps/web-app-portal && \
  URL="$URL" \
  VITE_AUTH_URL="https://auth.staging.$URL" \
  VITE_TRUSTED_ORIGINS="https://staging.$URL,https://*.staging.$URL,http://local.staging.$URL:5175" \
  npx vite --port 5175 > "$vite_log" 2>&1
) &
vite_pid=$!
trap "kill $vite_pid 2>/dev/null; rm -f $vite_log" EXIT

# Poll for readiness (max 30s)
for i in $(seq 1 30); do
  if curl -sf "http://local.staging.$URL:5175/" -o /dev/null 2>/dev/null; then
    pass "Vite bound to local.staging.$URL:5175 (proves DNS + cookie scope binding)"
    break
  fi
  if [ "$i" = 30 ]; then
    printf "  ${R}✗${X} Vite never responded on http://local.staging.$URL:5175\n"
    printf "       Vite log tail:\n"
    tail -20 "$vite_log" | sed 's/^/         /'
    exit 1
  fi
  sleep 1
done

root_code=$(curl -s -o /dev/null -w "%{http_code}" "http://local.staging.$URL:5175/")
[ "$root_code" = "200" ] && pass "GET / → 200" || fail "GET / → $root_code"

health_body=$(curl -s "http://local.staging.$URL:5175/api/health")
health_code=$(curl -s -o /dev/null -w "%{http_code}" "http://local.staging.$URL:5175/api/health")
if [ "$health_code" = "200" ] && echo "$health_body" | grep -q '"environment":"local"'; then
  pass "GET /api/health → 200 (config-loader chain intact: $health_body)"
else
  fail "GET /api/health → $health_code, body: $health_body"
fi

# ─── Phase 5: cookie scope (optional) ────────────────────────────────────
phase "Phase 5 — Cookie scope verification"

if [ -z "${TEST_AUTH_EMAIL:-}" ] || [ -z "${TEST_AUTH_PASSWORD:-}" ]; then
  skip "TEST_AUTH_EMAIL + TEST_AUTH_PASSWORD not set — skipping live signin"
  skip "(set both env vars to verify Set-Cookie Domain attribute via real signin)"
else
  signin_resp=$(curl -s -i -X POST "https://auth.staging.$URL/api/auth/sign-in/email" \
    -H "Content-Type: application/json" \
    -H "Origin: http://local.staging.$URL:5175" \
    -d "{\"email\":\"$TEST_AUTH_EMAIL\",\"password\":\"$TEST_AUTH_PASSWORD\"}" | tr -d '\r')

  status=$(echo "$signin_resp" | head -1 | awk '{print $2}')
  if [ "$status" != "200" ]; then
    fail "Signin returned HTTP $status (check TEST_AUTH_EMAIL/PASSWORD are valid for $URL)"
  fi
  pass "Signin succeeded (HTTP 200)"

  set_cookies=$(echo "$signin_resp" | grep -i "^set-cookie:" || true)
  if [ -z "$set_cookies" ]; then
    fail "Signin returned no Set-Cookie headers"
  fi

  expected="Domain=.staging.$URL"
  if echo "$set_cookies" | grep -qi -F "$expected"; then
    pass "Set-Cookie includes $expected (cookie scoped to .staging.$URL)"
  else
    printf "  ${R}✗${X} Set-Cookie missing %s\n" "$expected"
    printf "       Got:\n"
    echo "$set_cookies" | sed 's/^/         /'
    exit 1
  fi

  if echo "$set_cookies" | grep -qi "SameSite=None"; then
    pass "Set-Cookie includes SameSite=None (cross-scheme allowed)"
  else
    fail "Set-Cookie missing SameSite=None (browser will drop cookie on http→https hop)"
  fi
fi

# ─── Done ────────────────────────────────────────────────────────────────
printf "\n${G}${B}All checks passed.${X} Local-dev auth flow is wired correctly.\n"
