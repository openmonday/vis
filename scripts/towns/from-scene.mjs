// Converts a pocket-city scene.json (a square plot of a real town, made from OpenStreetMap by the pocket-city skill's
// fetch_osm.py, plot.py and prep.py: no AI is involved in the layout) into a town template the client lays the world
// out on (src/client/layers/base/town/). Developer tooling: run it once per town, by hand.
//
//   node scripts/towns/from-scene.mjs <scene.json> <out.json> [name] [boat gap in metres]
//
// prep.py lines every quay with illustrative boats; on a narrow canal that is a boat every few metres. A boat gap
// thins them so no two boats stand closer than the gap (none by default).
//
// The template keeps only what the layout and the ground need, in world units: the scene is in metres, and the world
// is drawn at M = 0.16 units to the metre (the scale of the people and cars, layers/details/vehicles.js). Map data ©
// OpenStreetMap contributors, ODbL; see src/client/NOTICE.md.
import { readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname } from 'node:path';

const M = 0.16;
const [input, output, name = basename(dirname(input)), gap = '0'] = process.argv.slice(2);
if (!input || !output) {
  console.error('usage: node scripts/towns/from-scene.mjs <scene.json> <out.json> [name]');
  process.exit(1);
}
const scene = JSON.parse(readFileSync(input, 'utf8'));
const r = (v) => Math.round(v * M * 1000) / 1000;
const unit = (v) => Math.round(v * 10000) / 10000;
const point = ([x, y]) => [r(x), r(y)];
const ring = (pts) => pts.map(point);
const polygons = (list = []) => list.map((poly) => poly.map(ring));

// The boats with no two closer than `gap` metres, kept in the scene's order.
function thin(boats, gap) {
  const kept = [];
  for (const boat of boats) if (kept.every((b) => Math.hypot(b.x - boat.x, b.y - boat.y) >= gap)) kept.push(boat);
  return kept;
}

const town = {
  name,
  attribution: 'Map data © OpenStreetMap contributors (ODbL), prepared with the pocket-city skill (April Zhu).',
  half: r(scene.meta.half),
  level: r(scene.meta.level ?? 3.2),
  buildings: scene.buildings.filter((b) => b.obb).map((b) => ({
    c: point(b.obb.c),
    ax: [unit(b.obb.ax[0]), unit(b.obb.ax[1])],
    L: r(b.obb.L),
    W: r(b.obb.W),
    ring: ring(b.ring),
    ...(b.cut ? { cut: true } : {}),
    ...(b.famous ? { famous: true } : {}),
    ...(b.lv ? { levels: b.lv } : {}),
  })),
  trees: scene.trees.map(([x, y]) => point([x, y])),
  lawns: scene.lawns.map(({ kind, r: rings }) => ({ kind, rings: rings.map(ring) })),
  roads: polygons(scene.roads),
  walk: polygons(scene.walk),
  paths: polygons(scene.paths),
  water: polygons(scene.water),
  sand: polygons(scene.sand),
  quay: polygons(scene.quay),
  quayShade: polygons(scene.quayShade),
  markings: (scene.markings ?? []).map(ring),
  centerlines: (scene.centerlines ?? []).map(({ p }) => ring(p)),
  routes: (scene.routes ?? []).map(({ kind, p }) => ({ kind, p: ring(p) })),
  boats: thin(scene.boats ?? [], Number(gap)).map(({ x, y, a, l }) => ({ x: r(x), z: r(y), a, l: r(l) })),
};
writeFileSync(output, JSON.stringify(town));
console.log(`${name}: ${town.buildings.length} buildings, ${town.trees.length} trees, ${town.routes.length} routes, half ${town.half}`);
