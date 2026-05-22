// Read-only API via routeConfig.defaultCRUD. Only `list` and `read` are
// auto-mounted; POST/PUT/DELETE return 404. /metadata is always available
// regardless of defaultCRUD. Authed (no routeConfig.public).
//
// Mounts at /api/audit-log → only GET /, GET /:id, GET /metadata.
import { createResourceRouter } from '@framework/resource-router';
import auditLog from '@schema/audit-log';
import type { RouteConfig } from '@framework/route-config';

export const routeConfig: RouteConfig = {
  defaultCRUD: ['list', 'read'],
};

export default createResourceRouter(auditLog);
