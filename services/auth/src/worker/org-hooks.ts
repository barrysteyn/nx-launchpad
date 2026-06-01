import { and, eq, isNull } from 'drizzle-orm';
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import * as schema from './schema';

// Hook fired by better-auth's organization plugin when a user is added to an
// organization. Seed `activeOrganizationId` on sessions that have none yet —
// only when NULL, so adding a user to a second org never hijacks the active-org
// context of their existing sessions (which would silently switch a logged-in
// tab from tenant A to tenant B).
export function createAfterAddMember(
  db: PostgresJsDatabase<typeof schema>,
): (args: {
  user: { id: string };
  organization: { id: string };
}) => Promise<void> {
  return async ({ user, organization }) => {
    await db
      .update(schema.session)
      .set({ activeOrganizationId: organization.id })
      .where(
        and(
          eq(schema.session.userId, user.id),
          isNull(schema.session.activeOrganizationId),
        ),
      );
  };
}
