import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

// The mapping file (data/mapping.json): { types: [string], themes: { [theme]: type } }.
// Only the pipeline writes it. Themes with no entry get a type by a hash of the theme label.

export const INITIAL_TYPES = ['tree', 'building'];

// FNV-1a, 32-bit. Stable across runs and machines. The client keeps its own copy.
export function hashLabel(label) {
  let h = 0x811c9dc5;
  for (const byte of Buffer.from(label, 'utf8')) {
    h ^= byte;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h;
}

// The type a theme gets when it has no entry in the mapping file.
export function typeForTheme(theme, types) {
  if (types.length === 0) throw new Error('the mapping file has no types');
  return types[hashLabel(theme) % types.length];
}

// Pure. Returns a new mapping in which each theme in `themes` without an entry has been
// given a type. Existing entries are left unchanged.
export function assignTypes(mapping, themes) {
  const out = { types: [...mapping.types], themes: { ...mapping.themes } };
  for (const theme of themes) {
    if (!Object.hasOwn(out.themes, theme)) out.themes[theme] = typeForTheme(theme, out.types);
  }
  return out;
}

function checkShape(mapping, path) {
  const ok =
    mapping && typeof mapping === 'object' &&
    Array.isArray(mapping.types) && mapping.types.every((t) => typeof t === 'string') &&
    mapping.themes && typeof mapping.themes === 'object' && !Array.isArray(mapping.themes);
  if (!ok) throw new Error(`${path} must hold { types: [string], themes: {} }`);
  return mapping;
}

// Reads the mapping file. If it does not exist, creates it with the initial types.
export async function loadMapping(path) {
  let text;
  try {
    text = await readFile(path, 'utf8');
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
    const fresh = { types: [...INITIAL_TYPES], themes: {} };
    await saveMapping(path, fresh);
    return fresh;
  }
  return checkShape(JSON.parse(text), path);
}

export async function saveMapping(path, mapping) {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, `${JSON.stringify(mapping, null, 2)}\n`);
}

// Gives the theme a type in the mapping file if it has none, and writes the file back.
export async function addThemeTypes(path, themes) {
  const mapping = await loadMapping(path);
  const next = assignTypes(mapping, themes);
  await saveMapping(path, next);
  return next;
}
