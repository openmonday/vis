// Reads and checks the mapping file for the client. It never writes the file.

export const EMPTY_MAPPING = { types: [], themes: {} };

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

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
