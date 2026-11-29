// Reads the summaries and the mapping file from the dev server. Throws only if the summaries cannot be listed at all.
// A missing or invalid mapping file is reported as a warning, and every theme then has no Object type.
import { EMPTY_MAPPING, parseMapping } from './mapping.js';
import { parseSummaries } from './summary.js';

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
