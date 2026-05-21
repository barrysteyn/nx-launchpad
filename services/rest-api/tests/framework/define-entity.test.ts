import { describe, it, expect } from 'vitest';
import { text, jsonb, integer, timestamp, boolean, pgEnum, defineEntity } from '../../src/framework/define-entity';

describe('column factories', () => {
  it('text() returns a marker with kind="text"', () => {
    const col = text({ notNull: true });
    expect(col.kind).toBe('text');
    expect(col.opts).toEqual({ notNull: true });
  });

  it('jsonb<T>() preserves T at the type level via a phantom property', () => {
    const col = jsonb<{ a: number }>({ notNull: true });
    expect(col.kind).toBe('jsonb');
    expect(col.opts).toEqual({ notNull: true });
  });

  it('integer(), timestamp(), boolean() return their respective markers', () => {
    expect(integer({}).kind).toBe('integer');
    expect(timestamp({}).kind).toBe('timestamp');
    expect(boolean({}).kind).toBe('boolean');
  });

  it('pgEnum returns a marker factory carrying the enum values', () => {
    const status = pgEnum('test_status', ['A', 'B'] as const);
    const col = status({ notNull: true });
    expect(col.kind).toBe('enum');
    expect(col.values).toEqual(['A', 'B']);
    expect(col.opts).toEqual({ notNull: true });
  });
});

describe('defineEntity', () => {
  it('produces a Drizzle pgTable with baseColumns + user columns', () => {
    const entity = defineEntity({
      table: 'widgets',
      columns: {
        label: text({ notNull: true }),
      },
    });
    // Drizzle exposes column names via the table object (Symbol.for("drizzle:Columns"))
    // but the simplest cross-version check is the Symbol-tagged table name:
    expect((entity as any)[Symbol.for('drizzle:Name')]).toBe('widgets');
  });

  it('attaches __meta to the returned table', () => {
    const entity = defineEntity({
      table: 'widgets',
      columns: { label: text({ notNull: true }) },
      meta: { label: { filterable: true } },
    });
    expect((entity as any).__meta).toEqual({ label: { filterable: true } });
  });

  it('attaches an empty __meta when none is provided', () => {
    const entity = defineEntity({
      table: 'widgets',
      columns: { label: text({ notNull: true }) },
    });
    expect((entity as any).__meta).toEqual({});
  });

  it('includes baseColumns (id, createdAt, modifiedAt) in the produced table', () => {
    const entity = defineEntity({
      table: 'widgets',
      columns: { label: text({ notNull: true }) },
    });
    const cols = (entity as any)[Symbol.for('drizzle:Columns')];
    expect(Object.keys(cols)).toEqual(expect.arrayContaining(['id', 'createdAt', 'modifiedAt', 'label']));
  });

  it('snake-cases camelCase column names', () => {
    const entity = defineEntity({
      table: 'widgets',
      columns: { ownerId: text({ notNull: true }), createdBy: text({}) },
    });
    const cols = (entity as any)[Symbol.for('drizzle:Columns')];
    // Drizzle stores the SQL column name on `.name`
    expect(cols.ownerId.name).toBe('owner_id');
    expect(cols.createdBy.name).toBe('created_by');
  });

  it('applies notNull when specified in column opts', () => {
    const entity = defineEntity({
      table: 'widgets',
      columns: {
        required: text({ notNull: true }),
        optional: text({}),
      },
    });
    const cols = (entity as any)[Symbol.for('drizzle:Columns')];
    expect(cols.required.notNull).toBe(true);
    expect(cols.optional.notNull).toBe(false);
  });
});
