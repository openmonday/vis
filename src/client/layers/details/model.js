// Pure placement. Radii enclose the drawn details in the x/z plane; car half-width separately
// limits which strokes can carry a car aligned with the road. All lengths are world units.
const GRASS = { radius: 0.36, area: 14, max: 400, spacing: 2.2 };
const FLOWER = { radius: 0.38, area: 45, max: 120, spacing: 2.5 };
const PERSON = { radius: 0.23, halfWidth: 0.17, area: 110, max: 60, spacing: 2.8,
  minTravel: 1.15, maxTravel: 4.0, speed: 0.60 };
const CAR = { radius: 0.53, halfWidth: 0.25, minTravel: 1.55, maxTravel: 6.5, speed: 1.30 };
const PAD = 0.06;
const TAU = 2 * Math.PI;

const at = ({ from, dx, dz }, t) => ({ x: from.x + t * dx, z: from.z + t * dz });
const squared = (x, z) => x * x + z * z;
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

function segment(from, to) {
  const dx = to.x - from.x, dz = to.z - from.z;
  return { from, to, dx, dz, length: Math.hypot(dx, dz) };
}

function distanceSquared(p, { from, dx, dz }) {
  const x = p.x - from.x, z = p.z - from.z;
  const along = (x * dx + z * dz) / squared(dx, dz);
  const t = Number.isNaN(along) ? 0 : clamp(along, 0, 1);
  return squared(x - t * dx, z - t * dz);
}

function inset({ minX, maxX, minZ, maxZ }, by) {
  return { minX: minX + by, maxX: maxX - by, minZ: minZ + by, maxZ: maxZ - by };
}

// Slab clipping: intersect the segment parameter with the interval inside each pair of sides.
// Touching an inflated footprint counts as a collision, including for a stationary detail.
function clip({ from, dx, dz }, { minX, maxX, minZ, maxZ }) {
  if (minX > maxX || minZ > maxZ) return null;
  let enter = 0, exit = 1;
  if (dx === 0) {
    if (from.x < minX || from.x > maxX) return null;
  } else {
    const a = (minX - from.x) / dx, b = (maxX - from.x) / dx;
    enter = Math.max(enter, Math.min(a, b));
    exit = Math.min(exit, Math.max(a, b));
  }
  if (dz === 0) {
    if (from.z < minZ || from.z > maxZ) return null;
  } else {
    const a = (minZ - from.z) / dz, b = (maxZ - from.z) / dz;
    enter = Math.max(enter, Math.min(a, b));
    exit = Math.min(exit, Math.max(a, b));
  }
  return enter <= exit ? [enter, exit] : null;
}

function fitsOutline(p, sides, radius) {
  let inside = false;
  for (const side of sides) {
    if (distanceSquared(p, side) <= radius * radius) return false;
    const { from, to, dx, dz } = side;
    if ((from.z > p.z) !== (to.z > p.z) && p.x < from.x + dx * (p.z - from.z) / dz) inside = !inside;
  }
  return inside;
}

function movingDetail(kind, surface, route, speed, random) {
  const reverse = random() < 0.5;
  const travel = reverse ? segment(route.to, route.from) : route;
  const phase = random();
  return {
    kind, surface, ...at(travel, phase), heading: Math.atan2(travel.dx, travel.dz),
    path: { from: travel.from, to: travel.to, phase, speed },
  };
}

function groundDetails(details, bounds, footprints, outlines, roads, random) {
  const area = (bounds.maxX - bounds.minX) * (bounds.maxZ - bounds.minZ);
  const occupied = [];
  for (const [kind, config] of [['person', PERSON], ['flower', FLOWER], ['grass', GRASS]]) {
    const target = Math.min(config.max, Math.ceil(area / config.area));
    const obstacles = footprints.map((rect) => inset(rect, -config.radius - PAD));
    for (let count = 0, tries = target * 18; count < target && tries > 0; tries--) {
      const centre = {
        x: bounds.minX + (bounds.maxX - bounds.minX) * random(),
        z: bounds.minZ + (bounds.maxZ - bounds.minZ) * random(),
      };
      const heading = random() * TAU;
      const halfTravel = kind === 'person' ? (PERSON.minTravel + random() * (PERSON.maxTravel - PERSON.minTravel)) / 2 : 0;
      // Keep the entire walking route inside a clear disk in the same outline, away from the
      // round caps and joins of the full printed road strokes, not just their centrelines.
      const clearance = halfTravel + config.radius + PAD;
      const safe = inset(bounds, clearance);
      if (centre.x < safe.minX || centre.x > safe.maxX || centre.z < safe.minZ || centre.z > safe.maxZ) continue;
      if (occupied.some(({ x, z, gap }) => squared(x - centre.x, z - centre.z) < (gap + config.spacing / 2 + halfTravel) ** 2)) continue;
      if (roads.some((road) => distanceSquared(centre, road) <= (road.halfWidth + clearance) ** 2)) continue;
      if (!outlines.some((sides) => fitsOutline(centre, sides, clearance))) continue;

      const x = Math.sin(heading) * halfTravel, z = Math.cos(heading) * halfTravel;
      const route = segment({ x: centre.x - x, z: centre.z - z }, { x: centre.x + x, z: centre.z + z });
      if (obstacles.some((rect) => clip(route, rect))) continue;
      details.push(kind === 'person'
        ? movingDetail(kind, 'ground', route, config.speed, random)
        : { kind, surface: 'ground', ...centre, heading });
      occupied.push({ ...centre, gap: config.spacing / 2 + halfTravel });
      count++;
    }
  }
}

function roadRoutes(roads, bounds, footprints, config, laneSigns) {
  const safe = inset(bounds, config.radius + PAD);
  const obstacles = footprints.map((rect) => inset(rect, -config.radius - PAD));
  const routes = [];
  for (const road of roads) {
    if (road.length < config.minTravel || road.halfWidth < config.halfWidth + PAD) continue;
    for (const side of laneSigns) {
      const offset = side * (road.halfWidth - config.halfWidth - PAD);
      const x = -road.dz / road.length * offset, z = road.dx / road.length * offset;
      const lane = segment({ x: road.from.x + x, z: road.from.z + z }, { x: road.to.x + x, z: road.to.z + z });
      const inside = clip(lane, safe);
      if (!inside) continue;
      // Stay clear of the tips as well as the sides of a stroke, even on a short isolated road.
      const cap = config.radius / lane.length;
      const start = Math.max(cap, inside[0]), end = Math.min(1 - cap, inside[1]);
      if ((end - start) * lane.length < config.minTravel) continue;
      // A narrow piece of one road can be blocked by an Object. Use either clear side if long
      // enough, never connect across the obstacle or across a bend to the next road segment.
      const blocked = obstacles.map((rect) => clip(lane, rect)).filter(Boolean).sort(([a], [b]) => a - b);
      let cursor = start;
      const keep = (lo, hi) => {
        const margin = 0.02 / lane.length;
        if ((hi - lo - margin * 2) * lane.length >= config.minTravel) {
          routes.push(segment(at(lane, lo + margin), at(lane, hi - margin)));
        }
      };
      for (const [lo, hi] of blocked) {
        if (lo >= end) break;
        keep(cursor, lo);
        cursor = Math.max(cursor, hi);
      }
      keep(cursor, end);
    }
  }
  return routes;
}

function roadDetails(details, roads, bounds, footprints, random) {
  const occupied = [];
  const roadLength = roads.reduce((sum, { length }) => sum + length, 0);
  for (const [kind, config, lanes, spacing, max] of [
    ['car', CAR, [0], 14, 30], ['person', PERSON, [-1, 1], 10, 50],
  ]) {
    const routes = roadRoutes(roads, bounds, footprints, config, lanes);
    const target = Math.min(max, Math.ceil(roadLength / spacing));
    for (let count = 0; count < target && routes.length;) {
      const i = Math.floor(random() * routes.length);
      const [available] = routes.splice(i, 1);
      const fraction = Math.min(1, config.maxTravel / available.length);
      const start = random() * (1 - fraction);
      const route = segment(at(available, start), at(available, start + fraction));
      const centre = at(route, 0.5);
      const gap = route.length / 2 + config.radius + 0.4;
      if (occupied.some(({ x, z, gap: other }) => squared(x - centre.x, z - centre.z) < (gap + other) ** 2)) continue;
      details.push(movingDetail(kind, 'road', route, config.speed, random));
      occupied.push({ ...centre, gap });
      count++;
    }
  }
}

// The axis-aligned box that holds a footprint turned by `turn`: conservative, so details keep clear of it.
function boxOf({ x, z, footprint: { w, d } }, turn) {
  const c = Math.abs(Math.cos(turn)), s = Math.abs(Math.sin(turn));
  const ex = (c * w + s * d) / 2, ez = (s * w + c * d) / 2;
  return { minX: x - ex, maxX: x + ex, minZ: z - ez, maxZ: z + ez };
}

export function buildDetails({ roads }, { base: { bounds, points }, boundaries: { outlines }, objects = [] }, random = Math.random) {
  const turns = new Map(objects.map(({ id, turn }) => [id, turn ?? 0]));
  const footprints = points.filter(({ x }) => x !== null).map((point) => boxOf(point, turns.get(point.id) ?? 0));
  const strokes = roads.flatMap(({ edge: { path }, width }) => path.slice(1).map((point, i) => ({
    ...segment(path[i], point), halfWidth: width / 2,
  })));
  const loops = outlines.filter(({ polygon }) => polygon.length >= 3).map(({ polygon }) =>
    polygon.map((point, i) => segment(point, polygon[(i + 1) % polygon.length])));
  const details = [];
  groundDetails(details, bounds, footprints, loops, strokes, random);
  roadDetails(details, strokes, bounds, footprints, random);
  return details;
}
