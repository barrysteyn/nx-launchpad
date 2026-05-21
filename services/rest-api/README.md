# rest-api

Cloudflare Worker service in the nx-launchpad monorepo. Hono on TypeScript, Neon Postgres via Hyperdrive, Drizzle ORM. See `docs/superpowers/specs/2026-05-20-rest-api-design.md` for the design.

## Local dev

```bash
nx run services/rest-api:serve
```

## Deploy

```bash
nx run services/rest-api:deploy:staging
```
