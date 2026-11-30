// Cleans an OpenStreetMap extract (pocket-city fetch_osm.py's osm.json) before pocket-city prep.py turns it into a
// scene. Developer tooling: build.mjs runs it between fetch_osm.py and plot.py.
//
//   node scripts/towns/clean-osm.mjs <osm.json> <clean.json>
//
// prep.py takes every waterway line but a culvert as open water, and widens a river with no width tag to 22 m. Two
// kinds of map data then put water under buildings, which the town would draw as houses standing in a river:
//   - water below ground: a waterway or water area in a tunnel of any kind (tunnel=yes, building_passage, culvert),
//     covered, underground, or on a layer below the ground. Those are dropped.
//   - a river drawn twice: as its banks (a water area) and as its centreline, widened to a guessed width that spills
//     over the banks. A centreline that runs inside a mapped water area is dropped: the area is the river's real shape.
// And one kind for every area: a multipolygon (a river, a lake, a wood) whose outer or inner ring is made of several
// ways. prep.py closes each way on its own, so a ring in three pieces becomes three wedges cut straight across the
// land. The pieces are joined into closed rings here; a ring that cannot be closed (part of it lies outside the
// download) is left out, and an area left with no outer ring is dropped.
import { readFileSync, writeFileSync } from 'node:fs';

const [input, output] = process.argv.slice(2);
if (!input || !output) {
  console.error('usage: node scripts/towns/clean-osm.mjs <osm.json> <clean.json>');
  process.exit(1);
}
const osm = JSON.parse(readFileSync(input, 'utf8'));

const isWaterArea = (t) => t.natural === 'water' || t.waterway === 'riverbank' || ['reservoir', 'basin'].includes(t.landuse) || Boolean(t.water);
const isWater = (t) => isWaterArea(t) || Boolean(t.waterway);
const belowGround = (t) => Boolean(t.tunnel && t.tunnel !== 'no') || t.covered === 'yes'
  || ['underground', 'underwater'].includes(t.location) || Number(t.layer) < 0;

// The rings of a way or a multipolygon relation, as [lon, lat] points.
function ringsOf(e) {
  if (e.type === 'way' && e.geometry?.length >= 4) return [e.geometry.map(({ lon, lat }) => [lon, lat])];
  if (e.type === 'relation') return (e.members ?? []).filter((m) => m.role === 'outer' && m.geometry?.length >= 4)
    .map((m) => m.geometry.map(({ lon, lat }) => [lon, lat]));
  return [];
}

function inside(rings, [x, y]) {
  let hit = false;
  for (const ring of rings) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i], [xj, yj] = ring[j];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
    }
  }
  return hit;
}

const same = (a, b) => a.lat === b.lat && a.lon === b.lon;
const closed = (g) => g.length >= 4 && same(g[0], g.at(-1));

// Joins the ways of one role into closed rings, end to end, turning a way round where needed.
function stitch(pieces) {
  const open = pieces.map((g) => [...g]);
  const rings = [];
  while (open.length) {
    let ring = open.shift();
    let grown = true;
    while (!closed(ring) && grown) {
      grown = false;
      for (let i = 0; i < open.length; i++) {
        const g = open[i];
        if (same(ring.at(-1), g[0])) ring = [...ring, ...g.slice(1)];
        else if (same(ring.at(-1), g.at(-1))) ring = [...ring, ...[...g].reverse().slice(1)];
        else if (same(ring[0], g.at(-1))) ring = [...g, ...ring.slice(1)];
        else if (same(ring[0], g[0])) ring = [...[...g].reverse(), ...ring.slice(1)];
        else continue;
        open.splice(i, 1);
        grown = true;
        break;
      }
    }
    if (closed(ring)) rings.push(ring);
  }
  return rings;
}

const dropped = { below: 0, twice: 0, unclosed: 0 };
const stitched = { relations: 0, rings: 0 };
// A multipolygon with its rings joined: one member per closed ring.
function joinRings(e) {
  if (e.type !== 'relation' || e.tags?.type !== 'multipolygon') return e;
  const members = (e.members ?? []).filter((m) => m.type === 'way' && m.geometry?.length >= 2);
  const byRole = (role) => members.filter((m) => (m.role || 'outer') === role).map((m) => m.geometry);
  const outer = stitch(byRole('outer')), inner = stitch(byRole('inner'));
  if (!outer.length) {
    dropped.unclosed += 1;
    return null;
  }
  if (outer.length + inner.length < members.length) stitched.relations += 1;
  stitched.rings += outer.length + inner.length;
  const rest = (e.members ?? []).filter((m) => m.type !== 'way');
  return {
    ...e,
    members: [...rest, ...outer.map((geometry) => ({ type: 'way', role: 'outer', geometry })),
      ...inner.map((geometry) => ({ type: 'way', role: 'inner', geometry }))],
  };
}

const kept = osm.elements.map(joinRings).filter(Boolean).filter((e) => {
  const t = e.tags ?? {};
  if (isWater(t) && belowGround(t)) {
    dropped.below += 1;
    return false;
  }
  return true;
});
const areas = kept.filter((e) => isWaterArea(e.tags ?? {})).map(ringsOf).filter((rings) => rings.length);
const elements = kept.filter((e) => {
  const t = e.tags ?? {};
  if (e.type !== 'way' || !t.waterway || t.waterway === 'riverbank' || !e.geometry?.length) return true;
  const points = e.geometry.map(({ lon, lat }) => [lon, lat]);
  const covered = points.filter((p) => areas.some((rings) => inside(rings, p))).length;
  if (covered / points.length >= 0.5) {
    dropped.twice += 1;
    return false;
  }
  return true;
});

writeFileSync(output, JSON.stringify({ ...osm, elements }));
console.log(`${input}: joined the rings of ${stitched.relations} multipolygons; dropped ${dropped.unclosed} that cannot close, `
  + `${dropped.below} water features below ground, ${dropped.twice} centrelines inside a water area`);
