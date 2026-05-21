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
