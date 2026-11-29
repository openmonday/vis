// Runs every theme region arrangement method on the same regions and prints the hard checks and the recorded movement,
// so the user can compare them. This is a script, not part of the page, and it is not a test. The page's own method
// switch shows the same arrangements on the world.
//
// Usage: node scripts/compare-regions.js [dataDir]
//   dataDir: a folder with summaries/ and mapping.json. Default: data/synthetic/world.
//
// Each region's area is the summed footprint of its Objects (footprint.js), as on the page. The new-theme check adds
// one session under a new theme and records how far each existing region moves. There is no pass or fail for that.

import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { heightFor } from '../src/client/world/object-details.js';
import { areaOf, footprintOf } from '../src/client/layers/base/footprint.js';
import { arrangeRegions, CLEARANCE, METHOD_NAMES, regionRadius } from '../src/client/layers/base/region/index.js';
import { compareText } from '../src/client/world/text.js';
import { typeFor } from '../src/client/world/types.js';

const here = dirname(fileURLToPath(import.meta.url));
const EPS = 1e-9;
const MOVED = 1e-9;

// Reads the sessions of a data folder: [{ id, theme, type, impact }].
export function loadSessions(dataDir) {
  const mapping = JSON.parse(readFileSync(join(dataDir, 'mapping.json'), 'utf8'));
  const summaryDir = join(dataDir, 'summaries');
  const summaries = readdirSync(summaryDir).sort(compareText).map((name) => (
    JSON.parse(readFileSync(join(summaryDir, name, 'summary.json'), 'utf8'))
  ));
  return summaries.map((s) => ({ id: s.id, theme: s.theme, impact: s.impact, type: typeFor(s.theme, mapping).type }));
}

// Regions for the arrangement: [{ label, count, area }], one per theme.
export function regionsFor(sessions) {
  const byTheme = new Map();
  for (const s of sessions) {
    const area = areaOf(footprintOf(s.type, heightFor(s.impact), s.id));
    const entry = byTheme.get(s.theme) ?? { label: s.theme, count: 0, area: 0 };
    entry.count += 1;
    entry.area += area;
    byTheme.set(s.theme, entry);
  }
  return [...byTheme.values()];
}

// Two circles overlap when their centres are nearer than the sum of their radii.
function overlappingPairs(regions, centres) {
  let count = 0;
  for (let i = 0; i < regions.length; i++) {
    for (let j = i + 1; j < regions.length; j++) {
      const p = centres.get(regions[i].label);
      const q = centres.get(regions[j].label);
      const sum = regionRadius(regions[i].area) + regionRadius(regions[j].area);
      if (Math.hypot(p.x - q.x, p.z - q.z) < sum - EPS) count++;
    }
  }
  return count;
}

// The hard checks for one method, and the movement when one new theme is added.
function checksFor(method, regions) {
  const centres = arrangeRegions(regions, method);
  const again = arrangeRegions(regions, method);
  const reversed = arrangeRegions([...regions].reverse(), method);
  const key = (m) => JSON.stringify([...m].sort(([a], [b]) => compareText(a, b)));

  // A new theme: one session, its footprint from a tree of impact 3, under a label no session has.
  const added = { label: 'zz-added', count: 1, area: areaOf(footprintOf('tree', heightFor(3), 'zz-added')) };
  const after = arrangeRegions([...regions, added], method);
  let moved = 0;
  let largest = 0;
  let total = 0;
  for (const r of regions) {
    const p = centres.get(r.label);
    const q = after.get(r.label);
    const d = Math.hypot(p.x - q.x, p.z - q.z);
    if (d > MOVED) moved++;
    largest = Math.max(largest, d);
    total += d;
  }

  return {
    method,
    placed: `${centres.size} of ${regions.length}`,
    overlapping: overlappingPairs(regions, centres),
    sameRun: key(centres) === key(again),
    sameOrder: key(centres) === key(reversed),
    moved: `${moved} of ${regions.length} moved, largest ${largest.toFixed(3)}, total ${total.toFixed(3)}`,
    centres,
  };
}

function printReport(results, regions) {
  console.log(`Regions: ${regions.length}, clearance ${CLEARANCE}. Area per region is the sum of its Objects' footprints.`);
  for (const r of [...regions].sort((a, b) => compareText(a.label, b.label))) {
    const radius = regionRadius(r.area).toFixed(3);
    console.log(`  region ${r.label}: ${r.count} session${r.count === 1 ? '' : 's'}, area ${r.area.toFixed(3)}, radius ${radius}`);
  }
  for (const res of results) {
    console.log(`\n== ${res.method}`);
    console.log(`  placed: ${res.placed}`);
    console.log(`  overlapping pairs: ${res.overlapping}`);
    console.log(`  same positions on a second run: ${res.sameRun}; with regions reversed: ${res.sameOrder}`);
    console.log(`  adding one new theme moves: ${res.moved}`);
    for (const [label, p] of [...res.centres].sort(([a], [b]) => compareText(a, b))) {
      console.log(`    ${label.padEnd(24)} x ${p.x.toFixed(3).padStart(8)}  z ${p.z.toFixed(3).padStart(8)}`);
    }
  }
}

function main(argv) {
  const dataDir = resolve(argv[0] ?? join(here, '../data/synthetic/world'));
  const regions = regionsFor(loadSessions(dataDir));
  const results = METHOD_NAMES.map((method) => checksFor(method, regions));
  printReport(results, regions);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main(process.argv.slice(2));
