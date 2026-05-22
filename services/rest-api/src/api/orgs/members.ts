// Nested sub-route: api/orgs/members.ts maps to /api/orgs/members.
// File-system routing handles arbitrary depth — drop the file in the folder,
// the framework auto-mounts at the matching path.
//
// Note this is a *separate resource* under the orgs namespace, NOT a
// /api/orgs/:id/members route. For dynamic-id sub-routes (e.g., listing
// the members of a specific org), define them inline in orgs/index.ts
// using Hono's `:id` params — see the spec for the convention.
import { createResourceRouter } from '@framework/resource-router';
import members from '@schema/orgs-members';

export default createResourceRouter(members);
