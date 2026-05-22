// Underscore-prefix convention: this file is private. The framework's
// auto-mount walks src/api/**/*.ts but skips any path segment that starts
// with `_` — so this file is NEVER mounted as a route, even though it
// lives in src/api/.
//
// Use it (or other `_*.ts` files) for utilities you want colocated with
// the routes that consume them:
//   import { CACHE_TTL_SECONDS } from '@api/_helpers';
//   import { formatActor } from '@api/_helpers';

export const CACHE_TTL_SECONDS = 300;

export function formatActor(userId: string, displayName: string | null): string {
  return displayName ? `${displayName} (${userId})` : userId;
}
