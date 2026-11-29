import { describe, expect, it } from 'vitest';
import {
  EMPTY_MAPPING, parseMapping, parseSummaries, readWorldData, summaryProblems,
} from '../../../src/client/data/summaries.js';

const valid = (id = 'pi-1') => ({
  id,
  date: '2026-01-05',
  summary: 'Set up the build',
  source: { app: 'pi' },
  qa: [{ q: 'Which tool?', a: 'Vite', model: 'model-a' }],
  theme: 'Tooling',
  impact: 3,
  images: [],
});

const text = (obj) => JSON.stringify(obj);

describe('parseSummaries', () => {
  it('reads a valid summary', () => {
    const { summaries, warnings } = parseSummaries([{ dir: 'pi-1', text: text(valid()) }]);
    expect(summaries).toEqual([valid()]);
    expect(warnings).toEqual([]);
  });

  it('turns a bad summary into a warning and still reads the rest', () => {
    const bad = { ...valid('bad'), impact: 7 };
    const { summaries, warnings } = parseSummaries([
      { dir: 'bad', text: text(bad) },
      { dir: 'pi-1', text: text(valid()) },
    ]);
    expect(summaries.map((s) => s.id)).toEqual(['pi-1']);
    expect(warnings).toHaveLength(1);
    expect(warnings[0].source).toBe('summaries/bad');
    expect(warnings[0].problem).toMatch(/impact/);
  });

  it('warns about a summary that cannot be read or is not JSON', () => {
    const { summaries, warnings } = parseSummaries([
      { dir: 'missing', error: 'summary.json is missing' },
      { dir: 'broken', text: '{ not json' },
      { dir: 'pi-1', text: text(valid()) },
    ]);
    expect(summaries).toHaveLength(1);
    expect(warnings.map((w) => w.source)).toEqual(['summaries/missing', 'summaries/broken']);
    expect(warnings[1].problem).toMatch(/not valid JSON/);
  });
});

describe('summaryProblems', () => {
  it('requires the id to match the directory name', () => {
    expect(summaryProblems(valid('pi-1'), 'pi-2')[0]).toMatch(/does not match the directory name/);
  });

  it('checks the date, the app, the Q&A count and the image names', () => {
    expect(summaryProblems({ ...valid(), date: '2026-02-30' }, 'pi-1')).toEqual([
      expect.stringMatching(/^date /),
    ]);
    expect(summaryProblems({ ...valid(), source: { app: 'vim' } }, 'pi-1')).toEqual([
      expect.stringMatching(/^source\.app /),
    ]);
    expect(summaryProblems({ ...valid(), qa: [] }, 'pi-1')).toEqual([expect.stringMatching(/^qa /)]);
    expect(summaryProblems({ ...valid(), images: [{ file: '../x.svg' }] }, 'pi-1')).toEqual([
      expect.stringMatching(/^images\[0\]\.file /),
    ]);
  });

  it('accepts a valid summary with an SVG image', () => {
    expect(summaryProblems({ ...valid(), images: [{ file: 'svg-1.svg', alt: 'chart' }] }, 'pi-1')).toEqual([]);
  });
});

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
