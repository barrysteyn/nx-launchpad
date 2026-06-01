// Constrain post-auth redirect destinations.
// Accepts same-origin relative paths (rejecting protocol-relative //evil.com),
// or absolute URLs whose origin matches an entry in VITE_TRUSTED_ORIGINS —
// the same allowlist the Worker enforces for CORS. Entries may include `*`
// as a wildcard segment (e.g. `http://localhost:*` for any dev port),
// matching the syntax of the worker's origin-matcher.
const regexSpecials = /[.+?^${}()|[\]\\/]/g;

function patternMatches(pattern: string, origin: string): boolean {
  if (!pattern.includes('*')) return origin === pattern;
  const escaped = pattern
    .split('*')
    .map((s) => s.replace(regexSpecials, '\\$&'))
    .join('[^/]*');
  return new RegExp(`^${escaped}$`).test(origin);
}

const TRUSTED_ORIGINS = (import.meta.env.VITE_TRUSTED_ORIGINS ?? '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

export function safeRedirect(
  raw: string | undefined,
  allowedOrigins: string[] = TRUSTED_ORIGINS,
): string {
  if (typeof raw !== 'string') return '/';
  // Reject any backslash — Chrome/Edge/Safari normalize `\` to `/` during URL
  // parsing, so paths like `/\evil.com/x` would otherwise pass the relative-
  // path shortcut and navigate off-origin.
  if (raw.includes('\\')) return '/';
  if (raw.startsWith('/') && !raw.startsWith('//')) return raw;
  try {
    const url = new URL(raw);
    if (allowedOrigins.some((p) => patternMatches(p, url.origin))) return raw;
  } catch {
    // malformed URL falls through to '/'
  }
  return '/';
}
