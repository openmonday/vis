import { createHash } from 'node:crypto';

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
