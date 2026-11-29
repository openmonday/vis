import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { checkDraft, checkDrafts } from '../../../src/pipeline/draft/validate.js';
import { makeSession } from '../../../src/pipeline/session/index.js';
import { extractSvgs } from '../../../src/pipeline/session/svg.js';

const SVG = '<svg xmlns="http://www.w3.org/2000/svg"><circle r="1"/></svg>';
const OTHER_SVG = '<svg viewBox="0 0 2 2"><rect width="1" height="1"/></svg>';
const session = makeSession({
  id: 'pi-1', date: '2026-03-14', app: 'pi', messages: [], svgs: extractSvgs([SVG]), models: ['claude-sonnet-5-5'],
});
const svgFile = session.svgs[0].name;

const goodSummary = (over = {}) => ({
  id: 'pi-1',
  date: '2026-03-14',
  summary: 'Planning a garden.',
  source: { app: 'pi' },
  qa: [{ q: 'What bed?', a: 'The north one.', model: 'claude-sonnet-5-5' }],
  theme: 'Gardening',
  keywords: ['Vite', 'Build setup'],
  impact: 3,
  images: [],
  ...over,
});

let root;
let summariesDir;

// Writes a draft directory under root/staging. `summary` is an object (written as JSON,
// so undefined fields are dropped) or a raw string. `files` maps file names to contents.
async function writeDraft(dirName, summary, files = {}) {
  const dir = join(root, 'staging', dirName);
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, 'summary.json'), typeof summary === 'string' ? summary : JSON.stringify(summary));
  for (const [name, content] of Object.entries(files)) {
    await mkdir(dirname(join(dir, name)), { recursive: true });
    await writeFile(join(dir, name), content);
  }
  return dir;
}

const fieldsOf = (problems) => problems.map((p) => p.field);

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'validate-'));
  summariesDir = join(root, 'summaries');
  await mkdir(summariesDir, { recursive: true });
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

describe('checkDraft', () => {
  it('scenario 1: a valid draft has no problems', async () => {
    const dir = await writeDraft('pi-1', goodSummary({ images: [{ file: svgFile, alt: 'a circle' }] }), { [svgFile]: SVG });
    expect(await checkDraft(dir, session, { summariesDir })).toEqual([]);
  });

  it('a valid draft with no images has no problems', async () => {
    const dir = await writeDraft('pi-1', goodSummary());
    expect(await checkDraft(dir, session, { summariesDir })).toEqual([]);
  });

  it('scenario 2: a missing field is rejected and named', async () => {
    const { summary, ...rest } = goodSummary();
    const dir = await writeDraft('pi-1', rest);
    expect(fieldsOf(await checkDraft(dir, session, { summariesDir }))).toEqual(['summary']);
  });

  it.each([
    ['empty theme', { theme: '' }, 'theme'],
    ['no keywords', { keywords: [] }, 'keywords'],
    ['keyword too long', { keywords: ['abcdefghijklm'] }, 'keywords'],
    ['qa with zero items', { qa: [] }, 'qa'],
    ['qa with six items', { qa: Array.from({ length: 6 }, () => ({ q: 'q', a: 'a', model: 'm' })) }, 'qa'],
    ['impact of 0', { impact: 0 }, 'impact'],
    ['impact of 6', { impact: 6 }, 'impact'],
    ['impact of 2.5', { impact: 2.5 }, 'impact'],
    ['impact as a string', { impact: '3' }, 'impact'],
    ['date in another format', { date: '14/03/2026' }, 'date'],
    ['date that is not a real day', { date: '2026-02-30' }, 'date'],
    ['source.app not known', { source: { app: 'vscode' } }, 'source.app'],
  ])('scenario 2: rejects %s and names the field', async (_, change, field) => {
    const dir = await writeDraft('pi-1', goodSummary(change));
    const problems = await checkDraft(dir, session, { summariesDir });
    expect(fieldsOf(problems)).toContain(field);
  });

  it('scenario 2: accepts codex as an app', async () => {
    const codexSession = makeSession({ id: 'pi-1', date: '2026-03-14', app: 'codex', messages: [], svgs: [], models: ['claude-sonnet-5-5'] });
    const dir = await writeDraft('pi-1', goodSummary({ source: { app: 'codex' } }));
    expect(await checkDraft(dir, codexSession, { summariesDir })).toEqual([]);
  });

  it('scenario 2: a qa item with an empty model is rejected and names the item', async () => {
    const dir = await writeDraft('pi-1', goodSummary({ qa: [{ q: 'q', a: 'a', model: '' }] }));
    expect(fieldsOf(await checkDraft(dir, session, { summariesDir }))).toEqual(['qa[0].model']);
  });

  it('a qa model that does not appear in the raw log is rejected and names the item', async () => {
    const dir = await writeDraft('pi-1', goodSummary({ qa: [{ q: 'q', a: 'a', model: 'made-up-model' }] }));
    expect(fieldsOf(await checkDraft(dir, session, { summariesDir }))).toEqual(['qa[0].model']);
  });

  it('a qa model that appears in the raw log is accepted', async () => {
    const dir = await writeDraft('pi-1', goodSummary({ qa: [{ q: 'q', a: 'a', model: 'claude-sonnet-5-5' }] }));
    expect(await checkDraft(dir, session, { summariesDir })).toEqual([]);
  });

  it('scenario 3: an id that differs from the directory name is rejected', async () => {
    const dir = await writeDraft('pi-other', goodSummary());
    expect(fieldsOf(await checkDraft(dir, session, { summariesDir }))).toContain('id');
  });

  it('scenario 3: a session that the raw logs do not contain is rejected', async () => {
    const dir = await writeDraft('pi-1', goodSummary());
    expect(fieldsOf(await checkDraft(dir, null, { summariesDir }))).toEqual(['id']);
  });

  it('scenario 4: an image that is not in the draft directory is rejected', async () => {
    const dir = await writeDraft('pi-1', goodSummary({ images: [{ file: svgFile }] }));
    expect(fieldsOf(await checkDraft(dir, session, { summariesDir }))).toEqual(['images[0].file']);
  });

  it.each(['../' + svgFile, '/etc/' + svgFile, 'nested/' + svgFile, 'picture.png'])(
    'scenario 4: an image path that escapes or is not an SVG file name (%s) is rejected',
    async (file) => {
      const dir = await writeDraft('pi-1', goodSummary({ images: [{ file }] }), { [svgFile]: SVG });
      expect(fieldsOf(await checkDraft(dir, session, { summariesDir }))).toContain('images[0].file');
    },
  );

  it('an alt that is not text is rejected', async () => {
    const dir = await writeDraft('pi-1', goodSummary({ images: [{ file: svgFile, alt: 3 }] }), { [svgFile]: SVG });
    expect(fieldsOf(await checkDraft(dir, session, { summariesDir }))).toEqual(['images[0].alt']);
  });

  it('scenario 5: an SVG in the directory that is not in the raw log is rejected, even if not listed', async () => {
    const dir = await writeDraft('pi-1', goodSummary(), { 'stray.svg': OTHER_SVG });
    const problems = await checkDraft(dir, session, { summariesDir });
    expect(problems.some((p) => p.field === 'files' && /stray\.svg/.test(p.problem))).toBe(true);
  });

  it('scenario 5: a listed SVG whose content is not in the raw log is rejected', async () => {
    const dir = await writeDraft('pi-1', goodSummary({ images: [{ file: svgFile }] }), { [svgFile]: OTHER_SVG });
    expect(fieldsOf(await checkDraft(dir, session, { summariesDir }))).toEqual(['images[0].file']);
  });

  it('scenario 6: an id that already has a summary is rejected as a duplicate, and the existing summary is untouched', async () => {
    await mkdir(join(summariesDir, 'pi-1'));
    await writeFile(join(summariesDir, 'pi-1', 'summary.json'), 'existing');
    const dir = await writeDraft('pi-1', goodSummary());
    const problems = await checkDraft(dir, session, { summariesDir });
    expect(fieldsOf(problems)).toEqual(['id']);
    expect(problems[0].problem).toMatch(/already/);
    expect(await readFile(join(summariesDir, 'pi-1', 'summary.json'), 'utf8')).toBe('existing');
  });

  it('a summary.json that is not valid JSON is rejected', async () => {
    const dir = await writeDraft('pi-1', '{ not json');
    expect(fieldsOf(await checkDraft(dir, session, { summariesDir }))).toEqual(['summary.json']);
  });

  it('a directory with no summary.json is rejected', async () => {
    const dir = join(root, 'staging', 'pi-1');
    await mkdir(dir, { recursive: true });
    expect(fieldsOf(await checkDraft(dir, session, { summariesDir }))).toEqual(['summary.json']);
  });

  it('a file in the directory that is neither summary.json nor a listed image is rejected', async () => {
    const dir = await writeDraft('pi-1', goodSummary(), { 'notes.txt': 'extra' });
    expect(fieldsOf(await checkDraft(dir, session, { summariesDir }))).toEqual(['files']);
  });

  it('scenario 8: checking writes nothing to the summaries folder or the draft', async () => {
    const dir = await writeDraft('pi-1', goodSummary({ images: [{ file: svgFile }] }), { [svgFile]: SVG });
    const before = await readdir(root, { recursive: true });
    await checkDraft(dir, session, { summariesDir });
    expect(await readdir(root, { recursive: true })).toEqual(before);
  });
});

describe('checkDrafts', () => {
  it('scenario 7: reports every draft, and one bad draft does not stop the others', async () => {
    const good = await writeDraft('pi-1', goodSummary());
    const bad = await writeDraft('pi-2', goodSummary({ id: 'pi-2', theme: '' }));
    const results = await checkDrafts([
      { draftDir: good, session },
      { draftDir: bad, session: makeSession({ id: 'pi-2', date: '2026-03-14', app: 'pi', messages: [], svgs: [], models: ['claude-sonnet-5-5'] }) },
    ], { summariesDir });
    expect(results.map((r) => r.draftDir)).toEqual([good, bad]);
    expect(results[0].problems).toEqual([]);
    expect(fieldsOf(results[1].problems)).toEqual(['theme']);
  });
});
