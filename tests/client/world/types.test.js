import { describe, expect, it } from 'vitest';
import { typeFor } from '../../../src/client/world/types.js';

describe('typeFor', () => {
  const mapping = { types: ['tree', 'building'], themes: { Gardening: 'tree', Odd: 'castle' } };

  it('returns the type a theme maps to', () => {
    expect(typeFor('Gardening', mapping)).toEqual({ type: 'tree', error: null });
  });

  it('reports a theme that names a type not in types, and gives no type', () => {
    const r = typeFor('Odd', mapping);
    expect(r.type).toBeNull();
    expect(r.error).toMatch(/not in types/);
  });

  it('reports a theme with no entry, and gives no type', () => {
    const r = typeFor('Cooking', mapping);
    expect(r.type).toBeNull();
    expect(r.error).toMatch(/no Object type/);
  });
});
