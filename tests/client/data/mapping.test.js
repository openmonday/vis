import { describe, expect, it } from 'vitest';
import { EMPTY_MAPPING, parseMapping } from '../../../src/client/data/mapping.js';

describe('parseMapping', () => {
  it('reads a valid mapping', () => {
    const mapping = { types: ['tree'], themes: { Tooling: 'tree' } };
    expect(parseMapping(JSON.stringify(mapping))).toEqual({ mapping, problem: null });
  });

  it('falls back to an empty mapping and says why when the file is invalid', () => {
    expect(parseMapping('{"types": "tree"}')).toEqual({
      mapping: EMPTY_MAPPING,
      problem: expect.stringMatching(/types/),
    });
  });
});
