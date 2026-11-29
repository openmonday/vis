// Runs every placement algorithm on the same input and prints the fixed checks and the positions, so the user can
// compare them. This is a script, not part of the page, and it is not a test.
//
// Usage: node scripts/compare-placement.js [dataDir] [--area N]
//   dataDir: a folder with summaries/ and mapping.json. Default: data/synthetic/world.
//   --area N: the area per Object used to size the regions. Default 6. Provisional: theme-region-layout sets it.
//
// The regions are a stand-in for theme-region-layout: circles sized by session count, laid in a row by label.
// Footprints come from the same size functions the page uses (forms.js, details.js).

import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { heightFor } from '../src/client/world/object-details.js';
import { forceLayout } from '../src/client/layers/base/placement/force.js';
import { latticeGrid } from '../src/client/layers/base/placement/lot-grid.js';
import { rejectionSampling } from '../src/client/layers/base/placement/rejection.js';
import { distance, fitsRegion, overlaps, place, radiusOf } from '../src/client/layers/base/placement/shared.js';
import { compareText } from '../src/client/world/text.js';
import { buildingParams, treeParams, variantFor } from '../src/client/world/size.js';
import { typeFor } from '../src/client/world/types.js';

const here = dirname(fileURLToPath(import.meta.url));
const ALGORITHMS = [['A lot-grid', latticeGrid], ['B force', forceLayout], ['C rejection', rejectionSampling]];
const GAP = 2; // world units between neighbouring regions in the row
const MOVED = 1e-9;

// Footprint of the Object the page would build: the same scale and width as forms.js.
export function footprintOf(type, height, id) {
  const variant = variantFor(id);
  const h = height * variant.scale;
  if (type === 'tree') {
    const w = treeParams(h, variant).w;
    return { w, d: w };
  }
  if (type === 'building') {
    const { w, d } = buildingParams(h, variant);
    return { w, d };
  }
  return { w: 0.6, d: 0.6 }; // placeholder box (forms.js placeholderForm)
}

// Reads the sessions of a data folder: { sessions: [{ id, theme }], footprints: Map<id, { w, d }> }.
export function loadWorld(dataDir) {
  const mapping = JSON.parse(readFileSync(join(dataDir, 'mapping.json'), 'utf8'));
  const summaryDir = join(dataDir, 'summaries');
  const summaries = readdirSync(summaryDir).sort(compareText).map((name) => (
    JSON.parse(readFileSync(join(summaryDir, name, 'summary.json'), 'utf8'))
  ));
  const footprints = new Map();
  const sessions = summaries.map((s) => {
    const { type } = typeFor(s.theme, mapping);
    footprints.set(s.id, footprintOf(type, heightFor(s.impact), s.id));
    return { id: s.id, theme: s.theme };
  });
  return { sessions, footprints };
}

// Circles sized by session count (area per Object x count = area of the circle), laid in a row by label, centred on x = 0.
export function regionsFor(sessions, area) {
  const counts = new Map();
  for (const s of sessions) counts.set(s.theme, (counts.get(s.theme) ?? 0) + 1);
  const labels = [...counts.keys()].sort(compareText);
  const radii = labels.map((t) => Math.sqrt((counts.get(t) * area) / Math.PI));
  const total = radii.reduce((sum, r) => sum + 2 * r, 0) + GAP * (labels.length - 1);
  const regions = new Map();
  let cursor = -total / 2;
  labels.forEach((t, i) => {
    regions.set(t, { x: cursor + radii[i], z: 0, radius: radii[i] });
    cursor += 2 * radii[i] + GAP;
  });
  return regions;
}

// Runs one algorithm and its checks: the same run twice, the same run with the sessions reversed, and a run with
// one session added (regions held fixed) to count how many of the others move.
function checksFor(name, algorithm, sessions, regions, footprints) {
  const run = place(sessions, regions, footprints, algorithm);
  const again = place(sessions, regions, footprints, algorithm);
  const reversed = place([...sessions].reverse(), regions, footprints, algorithm);
  const theme = new Map(sessions.map((s) => [s.id, s.theme]));

  const ids = [...run.positions.keys()].sort(compareText);
  let overlapping = 0;
  for (let i = 0; i < ids.length; i++) {
    for (let j = i + 1; j < ids.length; j++) {
      const p = run.positions.get(ids[i]);
      const q = run.positions.get(ids[j]);
      if (overlaps(p, radiusOf(footprints.get(ids[i])), q, radiusOf(footprints.get(ids[j])))) overlapping++;
    }
  }
  const outside = ids.filter((id) => (
    !fitsRegion(run.positions.get(id), radiusOf(footprints.get(id)), regions.get(theme.get(id)))
  )).length;

  const extra = { id: 'zz-added', theme: sessions[0].theme };
  const fp = new Map(footprints);
  fp.set(extra.id, footprintOf('tree', heightFor(3), extra.id));
  const after = place([...sessions, extra], regions, fp, algorithm);
  let moved = 0;
  let largest = 0;
  for (const id of ids) {
    if (!after.positions.has(id)) continue;
    const d = distance(run.positions.get(id), after.positions.get(id));
    if (d > MOVED) moved++;
    largest = Math.max(largest, d);
  }

  const key = (r) => JSON.stringify([...r.positions]);
  return {
    name,
    run,
    checks: {
      placed: `${run.positions.size} of ${sessions.length}`,
      problems: run.problems.length,
      overlapping,
      outside,
      sameRun: key(run) === key(again),
      sameOrder: key(run) === key(reversed),
      stability: `${moved} of ${ids.length} moved, largest ${largest.toFixed(3)}`,
    },
  };
}

function printReport(results, footprints, regions, area) {
  console.log(`Regions: ${regions.size}, area per Object ${area} (provisional). Footprints from the page's size functions.`);
  for (const [theme, r] of [...regions].sort(([a], [b]) => compareText(a, b))) {
    console.log(`  region ${theme}: centre (${r.x.toFixed(2)}, ${r.z.toFixed(2)}), radius ${r.radius.toFixed(2)}`);
  }
  for (const { name, run, checks } of results) {
    console.log(`\n== ${name}`);
    console.log(`  placed: ${checks.placed}; problems: ${checks.problems}`);
    console.log(`  overlapping pairs: ${checks.overlapping}; outside own region: ${checks.outside}`);
    console.log(`  same positions on a second run: ${checks.sameRun}; with sessions reversed: ${checks.sameOrder}`);
    console.log(`  adding one session moves: ${checks.stability}`);
    for (const p of run.problems) console.log(`  problem: ${p.id}: ${p.problem}`);
    for (const [id, p] of run.positions) {
      const r = radiusOf(footprints.get(id)).toFixed(3);
      console.log(`    ${id.padEnd(22)} x ${p.x.toFixed(3).padStart(8)}  z ${p.z.toFixed(3).padStart(8)}  r ${r}`);
    }
  }
}

function main(argv) {
  let area = 6;
  const args = [];
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--area') area = Number(argv[++i]);
    else args.push(argv[i]);
  }
  if (!(area > 0)) throw new Error('--area needs a positive number');
  const dataDir = resolve(args[0] ?? join(here, '../data/synthetic/world'));
  const { sessions, footprints } = loadWorld(dataDir);
  const regions = regionsFor(sessions, area);
  const results = ALGORITHMS.map(([name, algorithm]) => checksFor(name, algorithm, sessions, regions, footprints));
  printReport(results, footprints, regions, area);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main(process.argv.slice(2));
