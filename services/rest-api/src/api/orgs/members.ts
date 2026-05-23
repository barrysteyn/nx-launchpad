// Mounts at /api/orgs/members as a standalone resource. NOT a sub-route
// of /api/orgs/:id — for dynamic-id sub-routes, define them inline in
// orgs/index.ts with Hono's `:id` params instead.
import { createResourceRouter } from '@framework/resource-router';
import members from '@schema/orgs-members';

export default createResourceRouter(members);
