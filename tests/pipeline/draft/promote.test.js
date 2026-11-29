import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promoteDraft } from '../../../src/pipeline/draft/promote.js';
import { makeSession } from '../../../src/pipeline/session/index.js';
import { extractSvgs } from '../../../src/pipeline/session/svg.js';

const SVG = '<svg xmlns="http://www.w3.org/2000/svg"><circle r="1"/></svg>';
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
  images: [{ file: svgFile, alt: 'a circle' }],
  ...over,
});

let root;
let summariesDir;
let mappingPath;

async function writeDraft(dirName, summary, files = {}) {
  const dir = join(root, 'staging', dirName);
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, 'summary.json'), typeof summary === 'string' ? summary : JSON.stringify(summary));
  for (const [name, content] of Object.entries(files)) await writeFile(join(dir, name), content);
  return dir;
}

const exists = (p) => readFile(p).then(() => true, () => false);

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'promote-'));
  summariesDir = join(root, 'summaries');
  mappingPath = join(root, 'mapping.json');
  await mkdir(summariesDir, { recursive: true });
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

describe('promoteDraft', () => {
  it('scenario 1: a valid draft is promoted with its listed SVG, and the staging directory is removed', async () => {
    const summaryText = JSON.stringify(goodSummary());
    const dir = await writeDraft('pi-1', summaryText, { [svgFile]: SVG });
    const result = await promoteDraft(dir, session, { summariesDir, mappingPath });

    expect(result).toEqual({ promoted: true, problems: [] });
    const target = join(summariesDir, 'pi-1');
    expect((await readdir(target)).sort()).toEqual(['summary.json', svgFile].sort());
    expect(await readFile(join(target, 'summary.json'), 'utf8')).toBe(summaryText);
    expect(await readFile(join(target, svgFile), 'utf8')).toBe(SVG);
    expect(await exists(dir)).toBe(false);
  });

  it('scenario 2: an invalid draft is not promoted, stays in staging, and reports the field', async () => {
    const dir = await writeDraft('pi-1', goodSummary({ theme: '' }), { [svgFile]: SVG });
    const result = await promoteDraft(dir, session, { summariesDir, mappingPath });

    expect(result.promoted).toBe(false);
    expect(result.problems.map((p) => p.field)).toEqual(['theme']);
    expect(await exists(join(dir, 'summary.json'))).toBe(true);
    expect(await readdir(summariesDir)).toEqual([]);
  });

  it('scenario 6: a duplicate is refused and the existing summary is not changed', async () => {
    await mkdir(join(summariesDir, 'pi-1'));
    await writeFile(join(summariesDir, 'pi-1', 'summary.json'), 'existing');
    const dir = await writeDraft('pi-1', goodSummary(), { [svgFile]: SVG });
    const result = await promoteDraft(dir, session, { summariesDir, mappingPath });

    expect(result.promoted).toBe(false);
    expect(await readFile(join(summariesDir, 'pi-1', 'summary.json'), 'utf8')).toBe('existing');
    expect(await exists(join(dir, 'summary.json'))).toBe(true);
  });

  it('refuses a draft directory that has an extra file not listed in images, so the promoted directory holds only what is listed', async () => {
    const dir = await writeDraft('pi-1', goodSummary(), { [svgFile]: SVG, 'leftover.txt': 'x' });
    const result = await promoteDraft(dir, session, { summariesDir, mappingPath });
    expect(result.promoted).toBe(false);
    expect(await readdir(summariesDir)).toEqual([]);
  });

  it('a draft with no session in the raw logs is refused', async () => {
    const dir = await writeDraft('pi-1', goodSummary(), { [svgFile]: SVG });
    const result = await promoteDraft(dir, null, { summariesDir, mappingPath });
    expect(result.promoted).toBe(false);
    expect(result.problems.map((p) => p.field)).toEqual(['id']);
  });

  it('a valid draft with a new theme gets a type in the mapping file', async () => {
    const dir = await writeDraft('pi-1', goodSummary({ theme: 'Gardening' }), { [svgFile]: SVG });
    await promoteDraft(dir, session, { summariesDir, mappingPath });
    const mapping = JSON.parse(await readFile(mappingPath, 'utf8'));
    expect(mapping.types).toEqual(['tree', 'building']);
    expect(['tree', 'building']).toContain(mapping.themes.Gardening);
  });

  it('a later promotion with a theme that already has a type reuses that type', async () => {
    await writeFile(mappingPath, JSON.stringify({ types: ['tree', 'building'], themes: { Gardening: 'building' } }));
    const dir = await writeDraft('pi-1', goodSummary({ theme: 'Gardening' }), { [svgFile]: SVG });
    await promoteDraft(dir, session, { summariesDir, mappingPath });
    const mapping = JSON.parse(await readFile(mappingPath, 'utf8'));
    expect(mapping.themes.Gardening).toBe('building');
  });

  it('an invalid draft leaves the mapping file untouched', async () => {
    await writeFile(mappingPath, JSON.stringify({ types: ['tree', 'building'], themes: {} }));
    const dir = await writeDraft('pi-1', goodSummary({ theme: 'Gardening', impact: 9 }), { [svgFile]: SVG });
    await promoteDraft(dir, session, { summariesDir, mappingPath });
    expect(JSON.parse(await readFile(mappingPath, 'utf8')).themes).toEqual({});
  });
});
