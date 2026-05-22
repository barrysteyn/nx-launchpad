// Default pattern: authed group, full CRUD (POST, GET list, GET /:id, PUT, DELETE),
// plus /metadata. No routeConfig export = framework defaults apply.
//
// Mounts at /api/products.
import { createResourceRouter } from '@framework/resource-router';
import products from '@schema/products';

export default createResourceRouter(products);
