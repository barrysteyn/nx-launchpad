import { defineEntity, text, jsonb, pgEnum } from '@framework/define-entity';

const memberRole = pgEnum('org_member_role', ['OWNER', 'ADMIN', 'MEMBER']);
export const memberRoleEnum = memberRole.drizzle;

export default defineEntity({
  table: 'org_members',
  columns: {
    orgId:  text({ notNull: true }),
    userId: text({ notNull: true }),
    role:   memberRole({ notNull: true }),
    data:   jsonb<{ joinedVia: string; notes: string }>({ notNull: true }),
  },
  meta: {
    orgId:  { filterable: true },
    userId: { filterable: true },
    role:   { filterable: true },
  },
});
