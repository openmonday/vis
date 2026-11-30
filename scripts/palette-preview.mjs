// Draws the theme palette (src/client/core/palette.js) to an HTML page: each entry's date ramp, earliest to latest,
// with the roof tone it gives. Developer tooling.
//   node scripts/palette-preview.mjs <out.html>
import { writeFileSync } from 'node:fs';
import { THEME_COLOURS, tone } from '../src/client/core/palette.js';

const steps = [0, 0.25, 0.5, 0.75, 1];
const cell = (c, label = '') => `<div class="c" style="background:${c}" title="${c}">${label}</div>`;
const row = (entry) => `<div class="r"><span class="n">${entry.name} <small>${entry.kind}</small></span>${steps.map((t) => cell(tone(entry, t))).join('')}
  <span class="g"></span>${cell(tone(entry, 0.5, { light: -0.12, soft: 0.85 }), 'roof')}</div>`;
const html = `<!doctype html><meta charset="utf-8"><style>
body{font:13px system-ui;background:#f3efe6;color:#4a443c;padding:24px} .r{display:flex;align-items:center;gap:6px;margin:6px 0}
.n{width:130px} .c{width:64px;height:40px;border-radius:6px;font-size:10px;display:flex;align-items:end;justify-content:center;color:#0007}
.g{width:18px} h3{margin:18px 0 6px;font-weight:600}</style>
<h3>Theme colours, in the order themes take them: early → late</h3>${THEME_COLOURS.map(row).join('')}`;
if (!process.argv[2]) {
  console.error('usage: node scripts/palette-preview.mjs <out.html>');
  process.exit(1);
}
writeFileSync(process.argv[2], html);
