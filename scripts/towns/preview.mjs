// Draws a town template to SVG, a top view for checking it.
//   node scripts/towns/preview.mjs <town.json> <out.svg>
import { readFileSync, writeFileSync } from 'node:fs';
const [f, out] = process.argv.slice(2);
const t = JSON.parse(readFileSync(f, 'utf8')); const h = t.half;
const P = (pts) => pts.map(([x, y]) => `${(x + h).toFixed(2)},${(h - y).toFixed(2)}`).join(' ');
const polys = (list, fill, extra = '') => list.map((poly) => `<path d="${poly.map((r) => 'M' + P(r) + 'Z').join(' ')}" fill="${fill}" fill-rule="evenodd" ${extra}/>`).join('');
let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${2 * h} ${2 * h}" width="800" height="800"><rect width="100%" height="100%" fill="#f3eee2"/>`;
s += t.lawns.map((l) => polys([l.rings], l.kind === 'wood' ? '#9cc28a' : '#c4dea9')).join('');
s += polys(t.water, '#8fc3dc') + polys(t.sand, '#ecd9a6') + polys(t.quay, '#c9c1b3');
s += polys(t.roads, '#bdb6aa') + polys(t.walk, '#ddd3c0') + polys(t.paths, '#d6cfc2');
s += t.buildings.map((b) => `<polygon points="${P(b.ring)}" fill="${b.cut ? '#e08a7a' : b.famous ? '#e0b040' : '#8d8478'}" stroke="#333" stroke-width="0.05"/>`).join('');
s += t.trees.map(([x, y]) => `<circle cx="${x + h}" cy="${h - y}" r="0.35" fill="#3d7a3a"/>`).join('');
s += t.routes.map((r) => `<polyline points="${P(r.p)}" fill="none" stroke="#c03" stroke-width="0.06" opacity="0.5"/>`).join('');
s += t.boats.map((b) => `<circle cx="${b.x + h}" cy="${h - b.z}" r="0.3" fill="#fff" stroke="#036" stroke-width="0.08"/>`).join('');
writeFileSync(out, s + '</svg>');
