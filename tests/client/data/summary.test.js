import { describe, expect, it } from 'vitest';
import { parseSummaries, summaryProblems } from '../../../src/client/data/summary.js';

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

  it('checks the keywords: 1 to 5, each 1 to 12 characters, trimmed and unique', () => {
    const keywordError = (keywords) => summaryProblems({ ...valid(), keywords }, 'pi-1');
    expect(keywordError([])).toEqual([expect.stringMatching(/^keywords /)]);
    expect(keywordError(['a', 'b', 'c', 'd', 'e', 'f'])).toEqual([expect.stringMatching(/^keywords /)]);
    expect(keywordError(['abcdefghijklm'])).toEqual([expect.stringMatching(/^keywords /)]);
    expect(keywordError([' padded'])).toEqual([expect.stringMatching(/^keywords /)]);
    expect(keywordError(['same', 'same'])).toEqual([expect.stringMatching(/^keywords /)]);
    expect(keywordError(['Bakery', '茶房', 'a'])).toEqual([]);
    expect(keywordError(['abcdefghijkl'])).toEqual([]);
  });

  it('accepts a valid summary with an SVG image', () => {
    expect(summaryProblems({ ...valid(), images: [{ file: 'svg-1.svg', alt: 'chart' }] }, 'pi-1')).toEqual([]);
  });
});
