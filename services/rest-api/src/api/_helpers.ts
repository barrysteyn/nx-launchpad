export const CACHE_TTL_SECONDS = 300;

export function formatActor(
  userId: string,
  displayName: string | null,
): string {
  return displayName ? `${displayName} (${userId})` : userId;
}
