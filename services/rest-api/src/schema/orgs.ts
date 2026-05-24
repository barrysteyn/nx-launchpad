import { defineEntity, text, jsonb, pgEnum } from '@framework/define-entity';

const orgStatus = pgEnum('org_status', ['ACTIVE', 'SUSPENDED', 'ARCHIVED']);
export const orgStatusEnum = orgStatus.drizzle;

export default defineEntity({
  table: 'orgs',
  columns: {
    name: text({ notNull: true, unique: true }),
    ownerId: text({ notNull: true }),
    status: orgStatus({ notNull: true }),
    data: jsonb<{ plan: string; seats: number; website: string }>({
      notNull: true,
    }),
  },
  meta: {
    name: { filterable: true, sortable: true },
    ownerId: { filterable: true },
  },
});
