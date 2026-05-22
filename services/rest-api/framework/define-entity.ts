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
import type { FieldMeta } from './resource-router';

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
  | { kind: 'enum'; opts: ColumnOpts; values: readonly string[]; drizzle: PgEnum<[string, ...string[]]> };

export const text = (opts: ColumnOpts = {}): ColumnMarker => ({ kind: 'text', opts });
export const integer = (opts: ColumnOpts = {}): ColumnMarker => ({ kind: 'integer', opts });
export const timestamp = (opts: ColumnOpts = {}): ColumnMarker => ({ kind: 'timestamp', opts });
export const boolean = (opts: ColumnOpts = {}): ColumnMarker => ({ kind: 'boolean', opts });

// JSONB is a document store at heart — Postgres only enforces that *some* JSON
// is in the column, not which keys are present. To match that reality we wrap
// any user-supplied shape `T` in `DeepPartial<T>`: every field at every depth
// becomes optional at the TypeScript level. Callers write their JSONB type with
// natural `key: type` syntax (no `?:` punctuation to remember) and the type
// system stays honest about what's actually in storage. When a field is truly
// required, that's the signal to promote it to a spine column.
export type DeepPartial<T> = T extends object
  ? T extends Array<infer U>
    ? Array<DeepPartial<U>>
    : { [K in keyof T]?: DeepPartial<T[K]> }
  : T;

export const jsonb = <T = unknown>(opts: ColumnOpts = {}) =>
  ({ kind: 'jsonb' as const, opts, _t: null as unknown as DeepPartial<T> });

// pgEnum: eagerly create the drizzle PgEnum (with a stable Postgres type name),
// then return a callable marker factory. The drizzle enum is exposed on `.drizzle`
// so consumers can re-export it from their schema module — drizzle-kit walks the
// module's exports to discover enums for CREATE TYPE.
//
// Usage:
//   const statusEnum = pgEnum('resource_status', ['DRAFT', 'ACTIVE', 'ARCHIVED']);
//   export const resourceStatus = statusEnum.drizzle;  // <- re-export for drizzle-kit
//   defineEntity({ columns: { status: statusEnum({ notNull: true }) } })
export function pgEnum<V extends string>(name: string, values: readonly V[]) {
  const drizzle = drizzlePgEnum(name, values as [V, ...V[]]) as PgEnum<[V, ...V[]]>;
  const factory = (opts: ColumnOpts = {}) => ({
    kind: 'enum' as const,
    opts,
    values: values as readonly string[],
    drizzle: drizzle as unknown as PgEnum<[string, ...string[]]>,
  });
  return Object.assign(factory, { drizzle });
}

// Spine columns merged into every entity.
const baseColumns = {
  id: uuid('id').primaryKey().defaultRandom(),
  createdAt: drizzleTimestamp('created_at').notNull().defaultNow(),
  modifiedAt: drizzleTimestamp('modified_at').notNull().defaultNow(),
};

function snakeCase(s: string) {
  return s.replace(/(?<=[a-z0-9])([A-Z])/g, (_, c) => `_${c}`).toLowerCase();
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyColumnBuilder = any;

function buildColumn(_entityName: string, fieldName: string, marker: ColumnMarker): AnyColumnBuilder {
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
      col = marker.drizzle(colName);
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

// Author-supplied overrides on a single column's derived metadata. Every key
// is optional — the framework fills in defaults (label from snake-cased name,
// type from the Drizzle column, required from notNull, enumValues from pgEnum).
// `fields` is only meaningful on JSONB columns; on other types it has no effect.
export type FieldMetaOverride = Partial<FieldMeta>;

export type EntitySpec<Cols extends Record<string, ColumnMarker>> = {
  table: string;
  columns: Cols;
  indexes?: IndexSpec[];
  // Per-column metadata overrides. Keys must match a column name in `columns`
  // (TypeScript will catch typos). All override fields are optional.
  meta?: Partial<Record<keyof Cols, FieldMetaOverride>>;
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
