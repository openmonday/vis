// Draws layer L4: the people and cars that travel the street network, in ink.
// These are not session Objects. The movers are placed by the details model and move along their routes over time;
// each is a live stander: the painter asks where it stands now (place) to order it, then paints it at that pose. The
// plantings stand still, and are drawn like the Objects: a small tree from a sprite, a bush from a retained model.
import { drawNow } from '../../app/ink.js';
import { BODY_COLOURS, CAR_KINDS, M, carDraw, carFootprint, makeCar } from './vehicles.js';
import { dressed, pedestrian, walkerFootprint } from './figures.js';
import { routeAt } from './model.js';
import { CAM_K, INK, groundShadow } from '../../app/projection.js';
import { modelStander, treeStander } from '../objects/style/ink/index.js';
import { treePalette } from '../objects/style/ink/palette.js';
import { TREE_STYLES } from '../objects/style/ink/tree.js';
import { FULL_SPRAYS } from '../objects/crowns.js';

// The pose of a moving detail at a time: a point on its loop, advanced at its own speed. The loop wraps, so the
// pose is continuous at every time.
export function placed(detail, seconds) {
  const { path } = detail;
  if (!path) return detail;
  return { ...detail, ...routeAt(path.route, path.offset + seconds * path.speed) };
}

// The time the moving details are drawn at. The page sets it before each paint; nothing else changes.
let now = 0;
export function setDetailTime(seconds) { now = seconds; }

const meshes = new Map();
function carMesh(index) {
  const kind = CAR_KINDS[index % CAR_KINDS.length];
  if (!meshes.has(kind)) meshes.set(kind, makeCar(kind, { scale: M }));
  return meshes.get(kind);
}

// details: { movers, plantings }. Returns { movers: [live standers], standers: [still ones] }.
export function paintDetails({ movers, plantings }) {
  return { movers: paintMovers(movers), standers: plantings.map(paintPlanting) };
}

// The greens of the plantings: one family, varied by each planting's own number.
const GREEN = { hue: 96, saturation: 0.46, lightRange: { dark: 0.55, light: 0.88 } };
const SMALL_CROWN = { count: 16, scale: Math.sqrt(FULL_SPRAYS / 16) };
const BROADLEAF = TREE_STYLES.filter((form) => form !== 18);

function paintPlanting({ kind, x, z, h, seed }, i) {
  const style = { ...GREEN, hue: GREEN.hue + (seed % 28) - 14 };
  const palette = treePalette(style, (seed >>> 5) % 100 / 100, seed);
  if (kind === 'tree') {
    return treeStander({ key: `planting:${i}`, x, z, h, seed, palette, crowns: SMALL_CROWN, forms: BROADLEAF });
  }
  // A bush: three round clumps, the far ones darker.
  const r = h * 0.9;
  const fp = [[x - r, z - r], [x + r, z - r], [x + r, z + r], [x - r, z + r]];
  return modelStander({
    key: `planting:${i}`,
    fp,
    z1: h,
    shadow: groundShadow(fp.map(([a, b]) => [x + (a - x) * 0.7, z + (b - z) * 0.7]), h),
    record: (sketch) => {
      const clump = (dx, dz, k, tone) => sketch.disc([x + dx * r, z + dz * r, h * 0.55], r * k * CAM_K, r * k * 0.82 * CAM_K,
        { fill: palette.leaf[tone], stroke: INK, width: 0.6 });
      clump(0.25, 0.25, 0.75, 'd');
      clump(-0.3, 0.1, 0.8, 'm');
      clump(0.1, -0.3, 0.85, 'l');
    },
  });
}

function paintMovers(details) {
  return details.map((detail, i) => {
    const look = dressed(i * 7.7 + 1.3);
    const paint = BODY_COLOURS[Math.abs(Math.round(detail.x * 31 + detail.z * 17)) % BODY_COLOURS.length];
    const mesh = detail.kind === 'car' ? carMesh(i) : null;
    const pose = () => {
      const item = placed(detail, now);
      return { p: [item.x, item.z], d: [Math.cos(item.heading), Math.sin(item.heading)] };
    };
    return {
      key: `detail:${detail.kind}:${i}`,
      live: true,
      // Where it stands now: its footprint and height, for the painter's order.
      place() {
        const { p, d } = pose();
        const { fp, z1 } = mesh ? { fp: carFootprint({ p, d, mesh }), z1: mesh.H } : walkerFootprint({ p, look });
        return { fp, z1, at: [p[0], p[1], 0.1] };
      },
      paint(ctx, view) {
        const { p, d } = pose();
        drawNow(ctx, view, (sketch) => {
          if (mesh) carDraw(sketch, { p, d, mesh, paint });
          else pedestrian(sketch, { p, d, walked: (detail.path.speed / M) * now, look });
        });
      },
    };
  });
}
