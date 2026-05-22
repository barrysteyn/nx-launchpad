// Per-route file configuration. Users export `routeConfig` from any file in
// `src/api/**/*.ts` to override the defaults the framework auto-applies.
//
// All fields are optional — an undefined `routeConfig` (or any missing field)
// means "use the framework default":
//   - `public: undefined`        → authed group (JWT required)
//   - `defaultCRUD: undefined`   → all five CRUD operations are auto-mounted
export type CrudMethod = 'create' | 'list' | 'read' | 'update' | 'delete';

export type RouteConfig = {
  /** When true, the route mounts on the public group (no auth). Default: false. */
  public?: boolean;
  /** Which auto-generated CRUD operations to keep. Default: all five.
   *  `/metadata` and any user-added custom routes are always kept. */
  defaultCRUD?: CrudMethod[];
};
