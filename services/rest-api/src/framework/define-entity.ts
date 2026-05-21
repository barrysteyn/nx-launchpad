import {
  pgTable,
  text as drizzleText,
  integer as drizzleInteger,
  timestamp as drizzleTimestamp,
  boolean as drizzleBoolean,
  jsonb as drizzleJsonb,
  uuid,
  pgEnum as drizzlePgEnum,
  index,
  type PgEnum,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export type ColumnOpts = {
  notNull?: boolean;
  unique?: boolean;
  default?: unknown;
};

export type ColumnMarker =
  | { kind: 'text'; opts: ColumnOpts }
  | { kind: 'integer'; opts: ColumnOpts }
  | { kind: 'timestamp'; opts: ColumnOpts }
  | { kind: 'boolean'; opts: ColumnOpts }
  | { kind: 'jsonb'; opts: ColumnOpts; _t?: unknown }
  | { kind: 'enum'; opts: ColumnOpts; values: readonly string[] };

export const text = (opts: ColumnOpts = {}): ColumnMarker => ({ kind: 'text', opts });
export const integer = (opts: ColumnOpts = {}): ColumnMarker => ({ kind: 'integer', opts });
export const timestamp = (opts: ColumnOpts = {}): ColumnMarker => ({ kind: 'timestamp', opts });
export const boolean = (opts: ColumnOpts = {}): ColumnMarker => ({ kind: 'boolean', opts });

// jsonb is generic so callers can attach a TS shape: jsonb<{a: number}>({notNull:true}).
// The shape lives only at the type level (phantom `_t`); at runtime it's just a marker.
export const jsonb = <T = unknown>(opts: ColumnOpts = {}) =>
  ({ kind: 'jsonb' as const, opts, _t: null as unknown as T });

// pgEnum returns a marker factory so callers can write:
//   const status = pgEnum(['A', 'B'] as const);
//   { status: status({ notNull: true }) }
export function pgEnum<V extends string>(values: readonly V[]) {
  return (opts: ColumnOpts = {}) => ({
    kind: 'enum' as const,
    opts,
    values: values as readonly string[],
  });
}

// Spine columns merged into every entity.
const baseColumns = {
  id: uuid('id').primaryKey().defaultRandom(),
  createdAt: drizzleTimestamp('created_at').notNull().defaultNow(),
  modifiedAt: drizzleTimestamp('modified_at').notNull().defaultNow(),
};

// Cache pgEnum types so re-declaring the same set of values returns the same enum.
// Module-level state — per-isolate in Workers, no cross-request sharing.
const enumCache = new Map<string, PgEnum<[string, ...string[]]>>();
function resolveEnum(name: string, values: readonly string[]): PgEnum<[string, ...string[]]> {
  const key = `${name}:${values.join('|')}`;
  const cached = enumCache.get(key);
  if (cached) return cached;
  const en = drizzlePgEnum(name, values as [string, ...string[]]);
  enumCache.set(key, en);
  return en;
}

function snakeCase(s: string) {
  return s.replace(/(?<=[a-z0-9])([A-Z])/g, (_, c) => `_${c}`).toLowerCase();
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyColumnBuilder = any;

function buildColumn(entityName: string, fieldName: string, marker: ColumnMarker): AnyColumnBuilder {
  const colName = snakeCase(fieldName);
  let col: AnyColumnBuilder;
  switch (marker.kind) {
    case 'text':
      col = drizzleText(colName);
      break;
    case 'integer':
      col = drizzleInteger(colName);
      break;
    case 'timestamp':
      col = drizzleTimestamp(colName);
      break;
    case 'boolean':
      col = drizzleBoolean(colName);
      break;
    case 'jsonb':
      col = drizzleJsonb(colName);
      break;
    case 'enum': {
      const en = resolveEnum(`${entityName}_${snakeCase(fieldName)}_enum`, marker.values);
      col = en(colName);
      break;
    }
    default:
      throw new Error(`Unknown column kind: ${(marker as never as ColumnMarker).kind}`);
  }
  if (marker.opts.notNull) col = col.notNull();
  if (marker.opts.unique) col = col.unique();
  if (marker.opts.default !== undefined) col = col.default(marker.opts.default as never);
  return col;
}

export type IndexSpec = { name: string; on: string };

export type EntitySpec<Cols extends Record<string, ColumnMarker>> = {
  table: string;
  columns: Cols;
  indexes?: IndexSpec[];
  meta?: Record<string, Record<string, unknown>>;
};

export function defineEntity<Cols extends Record<string, ColumnMarker>>(
  spec: EntitySpec<Cols>,
) {
  const userColumns = Object.fromEntries(
    Object.entries(spec.columns).map(([k, v]) => [k, buildColumn(spec.table, k, v)]),
  );
  const table = pgTable(
    spec.table,
    { ...baseColumns, ...userColumns },
    () =>
      Object.fromEntries(
        (spec.indexes ?? []).map((ix) => [
          ix.name,
          index(ix.name).on(sql.raw(`(${ix.on})`)),
        ]),
      ),
  );
  // Attach metadata — drizzle-kit ignores extra properties when introspecting.
  return Object.assign(table, { __meta: spec.meta ?? {} });
}
