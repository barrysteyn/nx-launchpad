// File-system → HTTP path resolution for `src/api/**/*.ts`.
//
// Conventions:
//   - `src/api/<name>.ts`               → `/<name>`
//   - `src/api/<name>/index.ts`         → `/<name>`
//   - `src/api/<a>/<b>/<c>.ts`          → `/<a>/<b>/<c>`
//   - Any segment beginning with `_`    → file (and everything under that
//                                          folder) is private; not mounted.
//
// `buildRouteIndex` runs once at worker startup, takes the keys produced by
// Vite's `import.meta.glob('../api/**/*.ts', { eager: true })`, and returns
// both the mount table and any conflicts (e.g., both `foo.ts` and
// `foo/index.ts` resolving to the same path).

/**
 * Maps a glob-key (e.g., `../api/orgs/members.ts`) to its mount path
 * (e.g., `/orgs/members`). Returns `null` if any path segment is underscore-
 * prefixed (private file or folder).
 */
export function fileToMountPath(globKey: string): string | null {
  // Strip everything up to and including the `api/` segment, then drop `.ts`.
  const apiIndex = globKey.indexOf('/api/');
  if (apiIndex === -1) return null;
  const tail = globKey.slice(apiIndex + '/api/'.length).replace(/\.ts$/, '');

  const segments = tail.split('/');
  // Any underscore-prefixed segment (file or folder) makes the file private.
  if (segments.some((s) => s.startsWith('_'))) return null;

  // Collapse a trailing `index` segment: `orgs/index` → `/orgs`.
  if (segments[segments.length - 1] === 'index') segments.pop();

  return '/' + segments.join('/');
}

export type RouteIndex = {
  /** Map of glob-key → mount path for every file that should be auto-mounted. */
  mounts: Record<string, string>;
  /** Human-readable descriptions of mount-path collisions (e.g., `foo.ts` vs `foo/index.ts`). */
  conflicts: string[];
};

export function buildRouteIndex(globKeys: string[]): RouteIndex {
  const mounts: Record<string, string> = {};
  const byPath: Record<string, string[]> = {};

  for (const key of globKeys) {
    const path = fileToMountPath(key);
    if (path === null) continue;
    mounts[key] = path;
    (byPath[path] ??= []).push(key);
  }

  const conflicts: string[] = [];
  for (const [path, sources] of Object.entries(byPath)) {
    if (sources.length > 1) {
      conflicts.push(
        `Mount path "${path}" is claimed by multiple files: ${sources.join(', ')}`,
      );
    }
  }

  return { mounts, conflicts };
}
