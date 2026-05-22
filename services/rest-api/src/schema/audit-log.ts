import { defineEntity, text, jsonb } from '@framework/define-entity';

// Append-only log of actions taken in the system. Exposed read-only via the
// API (see `src/api/audit-log.ts` for the routeConfig that enforces this).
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
