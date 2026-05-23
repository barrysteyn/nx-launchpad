import { defineEntity, text, jsonb } from '@framework/define-entity';

export default defineEntity({
  table: 'audit_log',
  columns: {
    actorId:    text({ notNull: true }),
    action:     text({ notNull: true }),
    targetType: text({ notNull: true }),
    targetId:   text({}),
    data:       jsonb<{ before: unknown; after: unknown; reason: string }>({ notNull: true }),
  },
  meta: {
    actorId:    { filterable: true, sortable: true },
    action:     { filterable: true },
    targetType: { filterable: true },
  },
});
