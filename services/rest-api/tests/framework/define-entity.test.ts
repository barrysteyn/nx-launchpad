import { describe, it, expect } from 'vitest';
import { text, jsonb, integer, timestamp, boolean, pgEnum } from '../../src/framework/define-entity';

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
    const status = pgEnum(['A', 'B'] as const);
    const col = status({ notNull: true });
    expect(col.kind).toBe('enum');
    expect(col.values).toEqual(['A', 'B']);
    expect(col.opts).toEqual({ notNull: true });
  });
});
