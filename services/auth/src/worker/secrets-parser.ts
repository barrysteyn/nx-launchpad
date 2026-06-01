export type ParsedSecret = { version: number; value: string };

const cache = new Map<string, ParsedSecret[]>();

export function parseSecrets(
  raw: string | undefined,
): ParsedSecret[] | undefined {
  if (!raw) return undefined;
  const cached = cache.get(raw);
  if (cached) return cached;
  const parsed = raw.split(',').map(parseEntry);
  cache.set(raw, parsed);
  return parsed;
}

function parseEntry(entry: string): ParsedSecret {
  const trimmed = entry.trim();
  const colonIdx = trimmed.indexOf(':');
  if (colonIdx === -1) {
    throw new Error(
      `Invalid BETTER_AUTH_SECRETS entry: "${trimmed}". Expected "<version>:<secret>".`,
    );
  }
  const versionStr = trimmed.slice(0, colonIdx);
  // Reject partial-numeric versions like "1abc" — parseInt would silently
  // accept the numeric prefix and treat the entry as version 1, masking typos.
  if (!/^\d+$/.test(versionStr)) {
    throw new Error(
      `Invalid version in BETTER_AUTH_SECRETS: "${versionStr}". Must be a non-negative integer.`,
    );
  }
  const version = parseInt(versionStr, 10);
  const value = trimmed.slice(colonIdx + 1).trim();
  if (!value) {
    throw new Error(
      `Empty secret value for version ${version} in BETTER_AUTH_SECRETS.`,
    );
  }
  return { version, value };
}
