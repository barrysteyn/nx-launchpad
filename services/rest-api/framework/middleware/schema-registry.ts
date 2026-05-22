// Drizzle's `drizzle(client, { schema })` runtime call expects an object
// shaped like `{ tableName: pgTable, enumName: pgEnum, ... }` — keys are
// used to populate `db.query.<name>.findFirst()` etc.
//
// We build that registry automatically from the per-entity files in
// `src/schema/*.ts` via Vite's `import.meta.glob` (see `db.ts`). Each module
// has one `default` export (the entity table, via `defineEntity(...)`) and
// any number of named exports (e.g., the re-exported pgEnum that drizzle-kit
// needs for `CREATE TYPE`). This function flattens that across all modules
// into the shape Drizzle expects, keying each entity by its Drizzle table name.
//
// Pure function (no I/O, no Vite-specific magic) — kept separate from db.ts
// so it can be unit-tested without triggering the glob resolution.
export function buildSchemaRegistry(
  modules: Record<string, Record<string, unknown>>,
): Record<string, unknown> {
  const schema: Record<string, unknown> = {};
  for (const mod of Object.values(modules)) {
    for (const [name, val] of Object.entries(mod)) {
      if (name === 'default') {
        // Default exports are only registered if they're a real Drizzle table
        // (i.e., carry the `drizzle:Name` symbol). Anything else (string,
        // null, plain object without the symbol) is silently ignored.
        if (val && typeof val === 'object') {
          const tableName = (val as Record<symbol, unknown>)[Symbol.for('drizzle:Name')];
          if (typeof tableName === 'string') {
            schema[tableName] = val;
          }
        }
      } else {
        schema[name] = val;
      }
    }
  }
  return schema;
}
