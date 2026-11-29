import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  addThemeTypes, assignTypes, hashLabel, INITIAL_TYPES, loadMapping, typeForTheme,
} from '../../src/pipeline/mapping.js';

const TYPES = ['tree', 'building'];

describe('assignTypes', () => {
  it('gives an unmapped theme a type from its types list, and keeps existing entries', () => {
    const mapping = { types: TYPES, themes: { Gardening: 'building' } };
    const next = assignTypes(mapping, ['Gardening', 'Cooking']);
    expect(next.themes.Gardening).toBe('building');
    expect(TYPES).toContain(next.themes.Cooking);
    expect(next.types).toEqual(TYPES);
  });

  it('does not change its input', () => {
    const mapping = { types: TYPES, themes: {} };
    assignTypes(mapping, ['Cooking']);
    expect(mapping).toEqual({ types: TYPES, themes: {} });
  });

  it('gives the same unmapped theme the same type every time', () => {
    const a = assignTypes({ types: TYPES, themes: {} }, ['Cooking']).themes.Cooking;
    const b = assignTypes({ types: TYPES, themes: {} }, ['Cooking']).themes.Cooking;
    expect(a).toBe(b);
    expect(a).toBe(typeForTheme('Cooking', TYPES));
  });

  it('leaves a theme entry that names a type not in types as it is (the client reports it)', () => {
    const next = assignTypes({ types: TYPES, themes: { Odd: 'castle' } }, ['Odd']);
    expect(next.themes.Odd).toBe('castle');
  });

  it('hashes labels to a fixed value', () => {
    expect(hashLabel('')).toBe(0x811c9dc5);
    expect(hashLabel('a')).toBe(0xe40c292c);
  });
});

describe('addThemeTypes and loadMapping', () => {
  let root;
  let path;

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mapping-'));
    path = join(root, 'data', 'mapping.json');
  });

  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  it('creates the file with the initial types when it is missing', async () => {
    const mapping = await loadMapping(path);
    expect(mapping).toEqual({ types: INITIAL_TYPES, themes: {} });
    expect(JSON.parse(await readFile(path, 'utf8'))).toEqual({ types: INITIAL_TYPES, themes: {} });
  });

  it('writes an assigned type back to the file, and keeps it on the next call', async () => {
    await addThemeTypes(path, ['Cooking']);
    const first = JSON.parse(await readFile(path, 'utf8')).themes.Cooking;
    expect(INITIAL_TYPES).toContain(first);

    await writeFile(path, JSON.stringify({ types: INITIAL_TYPES, themes: { Cooking: 'building' } }));
    await addThemeTypes(path, ['Cooking']);
    expect(JSON.parse(await readFile(path, 'utf8')).themes.Cooking).toBe('building');
  });

  it('rejects a file with the wrong shape', async () => {
    await writeFile(join(root, 'bad.json'), JSON.stringify({ types: 'tree' }));
    await expect(loadMapping(join(root, 'bad.json'))).rejects.toThrow(/must hold/);
  });
});
