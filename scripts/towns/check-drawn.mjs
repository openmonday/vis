// Exports, for each named town as the world is laid out on it, the ground ring each building Object is drawn on, the
// real ring of the town building it stands on, and the town's roads; check-drawn.py measures them. Developer tooling.
//
//   node scripts/towns/check-drawn.mjs [--data data/synthetic/world] [--out .context/towns-work/drawn.json] town ...
//   .context/venv/bin/python scripts/towns/check-drawn.py .context/towns-work/drawn.json
import fs from 'node:fs';
const argv = process.argv.slice(2);
const option = (key, fallback) => (argv.includes(key) ? argv.splice(argv.indexOf(key), 2)[1] : fallback);
const dir = option('--data', 'data/synthetic/world');
const outFile = option('--out', '.context/towns-work/drawn.json');
const { buildBase } = await import('../../src/client/layers/base/model.js');
const { outlineKind, outlineRing } = await import('../../src/client/world/outline.js');
const { frameOf } = await import('../../src/client/layers/objects/style/ink/building.js');
const { variantFor } = await import('../../src/client/world/size.js');
const all = fs.readdirSync(dir + '/summaries').map((d) => JSON.parse(fs.readFileSync(`${dir}/summaries/${d}/summary.json`)));
const mapping = JSON.parse(fs.readFileSync(dir + '/mapping.json'));
const { chooseTown } = await import('../../src/client/layers/base/town/choose.js');
const { groupSessions } = await import('../../src/client/world/aggregate.js');
const { typeFor } = await import('../../src/client/world/types.js');
const isTree = (s) => typeFor(s.theme, mapping).type === 'tree';
const trees = all.filter(isTree), blds = all.filter((s) => !isTree(s));
const demand = { buildingSessions: blds.length, buildingThemes: new Set(blds.map((s) => s.theme)).size,
  naturalBuildings: groupSessions(blds).length, treeSessions: trees.length, treeThemes: new Set(trees.map((s) => s.theme)).size };
const out = {};
for (const name of argv) {
  const town = JSON.parse(fs.readFileSync(`src/client/towns/${name}.json`));
  const b = buildBase(all, mapping, { town });
  const t = b.town;
  const cropped = chooseTown([town], demand).town;
  const real = (x, z) => cropped.buildings.find((bb) => Math.abs(bb.c[0] - x) < 1e-6 && Math.abs(bb.c[1] - z) < 1e-6);
  const items = b.points.filter((p) => p.type === 'building').map((p) => {
    const { w, d } = p.footprint;
    const v = variantFor(p.id);
    const ring = p.outline ? p.outline.ring : p.landmark ? outlineRing('rect', w, d, v.seed) : outlineRing(outlineKind(p.id), w, d, v.seed);
    const f = frameOf({ x: p.x, z: p.z, turn: p.turn });
    const r = real(p.x, p.z);
    return { id: p.id, drawn: ring.map(([a, c]) => f.W([a, c, 0]).slice(0, 2)), real: r?.ring ?? null, obb: r ? { c: r.c, ax: r.ax, L: r.L, W: r.W } : null,
      fw: [w, d], h: p.height, landmark: p.landmark, form: p.outline?.form };
  });
  out[name] = { items, others: cropped.buildings.map((bb) => bb.ring), roads: t.ground?.roads ?? [], walk: t.ground?.walk ?? [], groundKeys: Object.keys(t.ground ?? t) };
}
fs.writeFileSync(outFile, JSON.stringify(out));
console.log(Object.entries(out).map(([k, v]) => `${k}: ${v.items.length} buildings, keys ${v.groundKeys}`).join('\n'));
