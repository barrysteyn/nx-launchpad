import { defineEntity, text, jsonb, pgEnum } from '@framework/define-entity';

const statusEnum = pgEnum('resource_status', ['DRAFT', 'ACTIVE', 'ARCHIVED'] as const);
// Re-export the drizzle PgEnum so drizzle-kit's introspection sees it and emits CREATE TYPE.
export const resourceStatus = statusEnum.drizzle;

export default defineEntity({
  table: 'resources',
  columns: {
    ownerId: text({ notNull: true }),
    status:  statusEnum({ notNull: true }),
    data:    jsonb<{
      description: string; 
      tags: string[]; 
      slug: string 
      foo: string
    }>({ notNull: true }),
  },
  indexes: [{ on: "data->>'slug'", name: 'resources_slug_idx' }],
  meta: { ownerId: { label: 'Owner', filterable: true, sortable: true } },
});
