import { describe, expect, it } from 'vitest';
import { EMPTY_MAPPING } from '../../../src/client/data/mapping.js';
import { readWorldData } from '../../../src/client/data/read.js';

const valid = (id = 'pi-1') => ({
  id,
  date: '2026-01-05',
  summary: 'Set up the build',
  source: { app: 'pi' },
  qa: [{ q: 'Which tool?', a: 'Vite', model: 'model-a' }],
  theme: 'Tooling',
  keywords: ['Vite', 'Build setup'],
  impact: 3,
  images: [],
});

const text = (obj) => JSON.stringify(obj);

describe('readWorldData', () => {
  const fakeFetch = (routes) => async (url) => {
    const route = routes[url];
    if (!route) return { ok: false, status: 404, json: async () => null, text: async () => '' };
    return { ok: true, status: 200, json: async () => route.json, text: async () => route.text ?? '' };
  };

  it('reads the summaries and the mapping from the dev server', async () => {
    const mapping = { types: ['tree'], themes: { Tooling: 'tree' } };
    const result = await readWorldData(fakeFetch({
      '/data/summaries': { json: [{ dir: 'pi-1', text: text(valid()) }] },
      '/data/mapping.json': { text: JSON.stringify(mapping) },
    }));
    expect(result).toEqual({ summaries: [valid()], mapping, warnings: [] });
  });

  it('warns and uses an empty mapping when mapping.json is missing', async () => {
    const result = await readWorldData(fakeFetch({
      '/data/summaries': { json: [] },
    }));
    expect(result.mapping).toEqual(EMPTY_MAPPING);
    expect(result.warnings).toEqual([expect.objectContaining({ source: 'mapping.json' })]);
  });
});
