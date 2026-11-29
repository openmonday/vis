import { createHash } from 'node:crypto';

// The Session record shared by the adapters, and later by validation and the skill.
// { id, date, app, messages: [{ role, text, timestamp, model }], svgs: [{ name, markup }], models: [id] }
// model: the model ID that produced the message if it is an answer (assistant), otherwise null.
// A model switch is a change between the model of one answer and the next.
// models: the distinct model IDs that produced an answer in the session, in first-appearance order.

export function makeSession({ id, date, app, messages, svgs, models }) {
  return { id, date, app, messages, svgs, models };
}

// The name is derived from the markup, so the same SVG always gets the same name.
export function svgName(markup) {
  return `svg-${createHash('sha256').update(markup).digest('hex').slice(0, 12)}.svg`;
}

const SVG_PATTERN = /<svg\b[\s\S]*?<\/svg>/g;

// Finds each distinct SVG in the given strings, in first-appearance order.
export function extractSvgs(strings) {
  const byMarkup = new Map();
  for (const s of strings) {
    for (const match of s.matchAll(SVG_PATTERN)) {
      if (!byMarkup.has(match[0])) byMarkup.set(match[0], svgName(match[0]));
    }
  }
  return [...byMarkup].map(([markup, name]) => ({ name, markup }));
}

// The local calendar date of an ISO timestamp, as YYYY-MM-DD.
export function formatLocalDate(isoTimestamp) {
  const d = new Date(isoTimestamp);
  if (Number.isNaN(d.getTime())) throw new Error(`invalid timestamp: ${isoTimestamp}`);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

// Every string value inside a tool call's arguments, at any depth.
export function collectStrings(value, out = []) {
  if (typeof value === 'string') out.push(value);
  else if (Array.isArray(value)) value.forEach((v) => collectStrings(v, out));
  else if (value && typeof value === 'object') Object.values(value).forEach((v) => collectStrings(v, out));
  return out;
}
