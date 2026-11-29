import { lstat, readFile, readdir } from 'node:fs/promises';
import { basename, join } from 'node:path';

// Checks one draft against the session summary contract (README "Data contract") and
// against the session the raw logs produced for its id. Returns a list of
// { field, problem }; an empty list means the draft is valid. Writes nothing.

export const APPS = ['pi', 'claude-code', 'codex'];

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const SVG_FILE_NAME = /^[^/\\]+\.svg$/; // a bare file name: no separators, so it stays in the draft directory

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isText = (v) => typeof v === 'string' && v.trim() !== '';

// Keywords: 1 to 5 per session, each 1 to 12 characters, trimmed and unique (README "Data contract").
export const KEYWORD_COUNT = [1, 5];
export const KEYWORD_LENGTH = 12;
export function keywordsOk(value) {
  if (!Array.isArray(value) || value.length < KEYWORD_COUNT[0] || value.length > KEYWORD_COUNT[1]) return false;
  const seen = new Set();
  for (const word of value) {
    if (typeof word !== 'string' || word !== word.trim() || word === '') return false;
    if ([...word].length > KEYWORD_LENGTH || seen.has(word)) return false;
    seen.add(word);
  }
  return true;
}

function isRealDate(value) {
  if (typeof value !== 'string' || !DATE_PATTERN.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

async function exists(path) {
  try {
    await lstat(path);
    return true;
  } catch {
    return false;
  }
}

export async function checkDraft(draftDir, session, { summariesDir }) {
  const problems = [];
  const add = (field, problem) => problems.push({ field, problem });
  const dirName = basename(draftDir);

  let summary;
  try {
    summary = JSON.parse(await readFile(join(draftDir, 'summary.json'), 'utf8'));
  } catch (err) {
    add('summary.json', err.code === 'ENOENT' ? 'missing' : `not readable as JSON (${err.message})`);
    return problems;
  }
  if (!isObject(summary)) {
    add('summary.json', 'must hold a JSON object');
    return problems;
  }

  if (!isText(summary.id)) {
    add('id', 'missing or empty');
  } else if (summary.id !== dirName) {
    add('id', `"${summary.id}" does not match the directory name "${dirName}"`);
  }
  if (session === null || session === undefined) {
    add('id', 'no session with this id was found in the raw logs');
  } else if (isText(summary.id) && session.id !== summary.id) {
    add('id', `"${summary.id}" does not match the session "${session.id}"`);
  }
  if (await exists(join(summariesDir, dirName))) {
    add('id', `a summary for "${dirName}" already exists`);
  }

  if (!isRealDate(summary.date)) add('date', 'must be a real date as YYYY-MM-DD');
  if (!isText(summary.summary)) add('summary', 'missing or empty');
  if (!isObject(summary.source)) {
    add('source', 'must be an object with an app');
  } else if (!APPS.includes(summary.source.app)) {
    add('source.app', `must be one of ${APPS.join(', ')}`);
  }
  if (!isText(summary.theme)) add('theme', 'missing or empty');
  if (!keywordsOk(summary.keywords)) {
    add('keywords', `must be a list of ${KEYWORD_COUNT[0]} to ${KEYWORD_COUNT[1]} keywords, each 1 to ${KEYWORD_LENGTH} characters, unique`);
  }
  if (!Number.isInteger(summary.impact) || summary.impact < 1 || summary.impact > 5) {
    add('impact', 'must be an integer from 1 to 5');
  }

  if (!Array.isArray(summary.qa)) {
    add('qa', 'must be a list');
  } else {
    if (summary.qa.length < 1 || summary.qa.length > 5) add('qa', 'must have 1 to 5 exchanges');
    summary.qa.forEach((item, i) => {
      if (!isObject(item)) {
        add(`qa[${i}]`, 'must be an object with q, a, and model');
        return;
      }
      for (const key of ['q', 'a', 'model']) {
        if (!isText(item[key])) add(`qa[${i}].${key}`, 'missing or empty');
      }
      if (session && isText(item.model) && !session.models.includes(item.model)) {
        add(`qa[${i}].model`, `"${item.model}" does not appear in the raw log`);
      }
    });
  }

  const listed = new Set(); // file names listed in images that are bare SVG names
  const images = [];
  if (!Array.isArray(summary.images)) {
    add('images', 'must be a list');
  } else {
    summary.images.forEach((img, i) => {
      const field = `images[${i}]`;
      if (!isObject(img)) {
        add(field, 'must be an object with a file');
        return;
      }
      if (img.alt !== undefined && typeof img.alt !== 'string') add(`${field}.alt`, 'must be text when present');
      if (!isText(img.file) || !SVG_FILE_NAME.test(img.file)) {
        add(`${field}.file`, 'must be an SVG file name in the session directory');
        return;
      }
      listed.add(img.file);
      images.push({ field, file: img.file });
    });
  }

  // The raw log's SVGs. Without a session, markup cannot be matched and the id is already rejected.
  const markups = session ? session.svgs.map((s) => s.markup) : null;
  const entries = new Map((await readdir(draftDir, { withFileTypes: true })).map((e) => [e.name, e]));

  for (const { field, file } of images) {
    const entry = entries.get(file);
    if (!entry || !entry.isFile()) {
      add(`${field}.file`, `${file} is not a file in the draft directory`);
      continue;
    }
    if (markups && !markups.includes(await readFile(join(draftDir, file), 'utf8'))) {
      add(`${field}.file`, `${file} does not match an SVG in the raw log`);
    }
  }

  for (const [name, entry] of entries) {
    if (name === 'summary.json' && entry.isFile()) continue;
    if (!entry.isFile()) {
      add('files', `${name} is not a regular file`);
      continue;
    }
    if (!listed.has(name)) {
      add('files', `${name} is not listed in images`);
      if (markups && name.endsWith('.svg') && !markups.includes(await readFile(join(draftDir, name), 'utf8'))) {
        add('files', `${name} does not match an SVG in the raw log`);
      }
    }
  }

  return problems;
}

// Checks each draft in turn. Each item is { draftDir, session }; the result lists every draft.
export async function checkDrafts(drafts, { summariesDir }) {
  const results = [];
  for (const { draftDir, session } of drafts) {
    results.push({ draftDir, problems: await checkDraft(draftDir, session, { summariesDir }) });
  }
  return results;
}
