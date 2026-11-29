// Reads the session summaries and the mapping file for the client. The client never writes them, and it
// never calls an AI model. The checks follow the fields in README "Data contract". The client shares no code
// with the pipeline, so it cannot match SVG markup against the raw log; it checks the fields only.
// The parsing functions take text, so they run in node. readWorldData fetches from the dev server (dev-plugin.js).

export const APPS = ['pi', 'claude-code', 'codex'];
export const EMPTY_MAPPING = { types: [], themes: {} };

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const SVG_FILE_NAME = /^[^/\\]+\.svg$/; // a bare file name, kept in the session directory

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isText = (v) => typeof v === 'string' && v.trim() !== '';

function isRealDate(value) {
  if (typeof value !== 'string' || !DATE_PATTERN.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

// Pure. The problems with one summary, as text. An empty list means the summary is valid.
// dirName is the name of the summary's directory, which must equal its id.
export function summaryProblems(summary, dirName) {
  if (!isObject(summary)) return ['summary.json must hold a JSON object'];
  const problems = [];
  const add = (field, problem) => problems.push(`${field} ${problem}`);

  if (!isText(summary.id)) add('id', 'is missing or empty');
  else if (summary.id !== dirName) add('id', `"${summary.id}" does not match the directory name "${dirName}"`);
  if (!isRealDate(summary.date)) add('date', 'must be a real date as YYYY-MM-DD');
  if (!isText(summary.summary)) add('summary', 'is missing or empty');
  if (!isObject(summary.source) || !APPS.includes(summary.source.app)) add('source.app', `must be one of ${APPS.join(', ')}`);
  if (!isText(summary.theme)) add('theme', 'is missing or empty');
  if (!Number.isInteger(summary.impact) || summary.impact < 1 || summary.impact > 5) {
    add('impact', 'must be an integer from 1 to 5');
  }

  if (!Array.isArray(summary.qa) || summary.qa.length < 1 || summary.qa.length > 5) {
    add('qa', 'must be a list of 1 to 5 exchanges');
  } else {
    summary.qa.forEach((item, i) => {
      if (!isObject(item)) {
        add(`qa[${i}]`, 'must be an object with q, a and model');
        return;
      }
      for (const key of ['q', 'a', 'model']) {
        if (!isText(item[key])) add(`qa[${i}].${key}`, 'is missing or empty');
      }
    });
  }

  if (!Array.isArray(summary.images)) {
    add('images', 'must be a list');
  } else {
    summary.images.forEach((img, i) => {
      if (!isObject(img) || !isText(img.file) || !SVG_FILE_NAME.test(img.file)) {
        add(`images[${i}].file`, 'must be an SVG file name in the session directory');
      } else if (img.alt !== undefined && typeof img.alt !== 'string') {
        add(`images[${i}].alt`, 'must be text when present');
      }
    });
  }
  return problems;
}

// Pure. entries are what the dev server lists: [{ dir, text }] or [{ dir, error }].
// Returns the valid summaries and one warning per summary that could not be used. A bad summary never stops the rest.
export function parseSummaries(entries) {
  const summaries = [];
  const warnings = [];
  for (const { dir, text, error } of entries) {
    const source = `summaries/${dir}`;
    if (error) {
      warnings.push({ source, problem: error });
      continue;
    }
    let summary;
    try {
      summary = JSON.parse(text);
    } catch (err) {
      warnings.push({ source, problem: `summary.json is not valid JSON (${err.message})` });
      continue;
    }
    const problems = summaryProblems(summary, dir);
    if (problems.length > 0) {
      warnings.push({ source, problem: problems.join('; ') });
      continue;
    }
    summaries.push(summary);
  }
  return { summaries, warnings };
}

// Pure. Returns { mapping, problem }. problem is null when the mapping is valid; otherwise mapping is EMPTY_MAPPING.
export function parseMapping(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch (err) {
    return { mapping: EMPTY_MAPPING, problem: `mapping.json is not valid JSON (${err.message})` };
  }
  const valid = isObject(data) && Array.isArray(data.types) && data.types.every((t) => typeof t === 'string')
    && isObject(data.themes);
  if (!valid) {
    return { mapping: EMPTY_MAPPING, problem: 'mapping.json must hold { types: [string], themes: {} }' };
  }
  return { mapping: { types: data.types, themes: data.themes }, problem: null };
}

// Reads the summaries and the mapping file from the dev server. Throws only if the summaries cannot be listed at all.
// A missing or invalid mapping file is reported as a warning, and every theme then has no Object type.
export async function readWorldData(fetchFn = globalThis.fetch) {
  const listed = await fetchFn('/data/summaries');
  if (!listed.ok) throw new Error(`cannot list the summaries (HTTP ${listed.status})`);
  const { summaries, warnings } = parseSummaries(await listed.json());

  const res = await fetchFn('/data/mapping.json');
  let mapping = EMPTY_MAPPING;
  if (res.ok) {
    const parsed = parseMapping(await res.text());
    mapping = parsed.mapping;
    if (parsed.problem) warnings.push({ source: 'mapping.json', problem: parsed.problem });
  } else {
    warnings.push({ source: 'mapping.json', problem: `not found (HTTP ${res.status}); no theme has an Object type` });
  }
  return { summaries, mapping, warnings };
}
