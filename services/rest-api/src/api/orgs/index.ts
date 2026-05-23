import { createResourceRouter } from '@framework/resource-router';
import orgs from '@schema/orgs';

const router = createResourceRouter(orgs);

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
