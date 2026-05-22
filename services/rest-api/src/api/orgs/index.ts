// Folder + index.ts: this file maps to /api/orgs. The presence of sibling
// files like ./members.ts extends the route tree (→ /api/orgs/members).
//
// Demonstrates: a full-CRUD resource with an additional custom action
// alongside the auto-generated routes. The custom action is preserved by
// the framework's CRUD filter even when defaultCRUD is set (we don't set
// it here, but it'd still be there).
import { createResourceRouter } from '@framework/resource-router';
import orgs from '@schema/orgs';

const router = createResourceRouter(orgs);

// Custom action: POST /api/orgs/:id/transfer-ownership
// This route is NOT one of the canonical CRUD shapes, so the filter
// (when defaultCRUD is set) always keeps it.
router.post('/:id/transfer-ownership', async (c) => {
  const orgId = c.req.param('id');
  const { newOwnerId } = await c.req.json<{ newOwnerId: string }>();
  return c.json({
    orgId,
    newOwnerId,
    transferred: true,
    at: new Date().toISOString(),
  });
});

export default router;
