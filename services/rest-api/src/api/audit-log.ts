import { createResourceRouter } from '@framework/resource-router';
import auditLog from '@schema/audit-log';
import type { RouteConfig } from '@framework/route-config';

export const routeConfig: RouteConfig = {
  defaultCRUD: ['list', 'read'],
};

export default createResourceRouter(auditLog);
