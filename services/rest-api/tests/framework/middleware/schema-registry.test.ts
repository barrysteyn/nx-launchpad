import { describe, it, expect } from 'vitest';
import { buildSchemaRegistry } from '../../../src/framework/middleware/schema-registry';

const NAME = Symbol.for('drizzle:Name');

describe('buildSchemaRegistry', () => {
  it('keys default exports by their Drizzle table name', () => {
    const fakeTable = { [NAME]: 'widgets' };
    const modules = {
      './widgets.ts': { default: fakeTable },
    };

    expect(buildSchemaRegistry(modules)).toEqual({ widgets: fakeTable });
  });

  it('preserves named exports (e.g., re-exported pgEnums)', () => {
    const fakeTable = { [NAME]: 'resources' };
    const fakeEnum = { kind: 'pgEnum', values: ['DRAFT', 'ACTIVE'] };
    const modules = {
      './resources.ts': { default: fakeTable, resourceStatus: fakeEnum },
    };

    expect(buildSchemaRegistry(modules)).toEqual({
      resources: fakeTable,
      resourceStatus: fakeEnum,
    });
  });

  it('handles multiple schema modules', () => {
    const users = { [NAME]: 'users' };
    const posts = { [NAME]: 'posts' };
    const modules = {
      './users.ts': { default: users },
      './posts.ts': { default: posts },
    };

    expect(buildSchemaRegistry(modules)).toEqual({ users, posts });
  });

  it('skips defaults that lack a drizzle:Name symbol (not a real table)', () => {
    const modules = {
      './stray.ts': { default: 'just a string' },
      './alsoStray.ts': { default: { unrelated: 'object' } },
    };

    expect(buildSchemaRegistry(modules)).toEqual({});
  });

  it('returns an empty registry when no modules are passed', () => {
    expect(buildSchemaRegistry({})).toEqual({});
  });

  it('ignores `default: null` or `default: undefined`', () => {
    const modules = {
      './a.ts': { default: null },
      './b.ts': { default: undefined },
    };

    expect(buildSchemaRegistry(modules)).toEqual({});
  });
});
