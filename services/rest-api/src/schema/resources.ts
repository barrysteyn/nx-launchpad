import { defineEntity, text, jsonb, pgEnum } from '../framework/define-entity';

const status = pgEnum(['DRAFT', 'ACTIVE', 'ARCHIVED'] as const);

export default defineEntity({
  table: 'resources',
  columns: {
    ownerId: text({ notNull: true }),
    status: status({ notNull: true }),
    data: jsonb<{ description?: string; tags: string[]; slug?: string }>({ notNull: true }),
  },
  indexes: [{ on: "data->>'slug'", name: 'resources_slug_idx' }],
  meta: { ownerId: { label: 'Owner', filterable: true, sortable: true } },
});
