// Draws layer L4: the small moving and still details around the world, in ink.
// These are not session Objects: their positions may differ each time and they may move.
import { CAM_K, INK, PALS, PLANT_INK, P, edge, f, mix, shape } from '../../app/projection.js';
import { PAL } from '../ground/palette.js';
import { BODY_COLOURS, CAR_KINDS, M, carDraw, makeCar } from './vehicles.js';
import { dressed, pedestrian } from './figures.js';

// A stable number from a ground position, so one tuft looks the same on every paint and after a reload.
const hashAt = (x, z) => {
  const v = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return v - Math.floor(v);
};

// A moving detail turns in place at each end of its path: a half turn keeps it on the same stretch of road.
export function placed(detail, seconds) {
  const { x, z, heading, path } = detail;
  if (!path) return detail;
  const { from, to, phase, speed } = path;
  const dx = to.x - from.x, dz = to.z - from.z, length = Math.hypot(dx, dz) || 1;
  const cycle = (((phase + seconds * (speed / length)) % 2) + 2) % 2;
  const step = cycle >= 1 ? 2 - cycle : cycle;
  return {
    ...detail,
    x: from.x + dx * step,
    z: from.z + dz * step,
    heading: cycle >= 1 ? heading + Math.PI : heading,
  };
}

// The time the moving details are drawn at. The page sets it before each paint; nothing else changes.
let now = 0;
export function setDetailTime(seconds) { now = seconds; }

// Grass and flowers are drawn as small ink ink tufts. Colours: the kit's ground palette and plant ink.
function tuft({ x, z, heading, kind }) {
  const r = hashAt(x, z), cs = Math.cos(heading), sn = Math.sin(heading);
  const at = (u, v, h) => [x + (u * cs - v * sn), z + (u * sn + v * cs), h];
  if (kind === 'flower') {
    const petal = mix(PALS.blush.m, PALS.mustard.m, r);
    let s = shape([[at(-0.1, -0.1, 0.01), at(0.1, -0.1, 0.01), at(0.1, 0.1, 0.01), at(-0.1, 0.1, 0.01)]], 'rgba(65,83,143,.16)', 0);
    for (let i = 0; i < 3; i++) {
      const u = (i - 1) * 0.08, h = 0.18 + r * 0.1;
      s += edge(at(u, 0, 0), at(u, 0, h), mix(PAL.grass, PLANT_INK, 0.4), 0.6);
      const [X, Y] = P(...at(u, 0, h));
      s += `<circle cx="${f(X)}" cy="${f(Y)}" r="${f(0.03 * CAM_K)}" fill="${petal}" stroke="${INK}" stroke-width="0.45"/>`;
    }
    return s;
  }
  const blade = mix(PAL.grass, PAL.walk, r * 0.4);
  let s = '';
  for (let i = 0; i < 3; i++) {
    const u = (i - 1) * 0.07, h = 0.2 + r * 0.16, lean = (r - 0.5) * 0.2;
    s += shape([at(u - 0.03, 0, 0), at(u + 0.03, 0, 0), at(u + lean, 0, h)], mix(blade, PLANT_INK, i * 0.1), 0.45);
  }
  return s;
}

const meshes = new Map();
function carMesh(index) {
  const kind = CAR_KINDS[index % CAR_KINDS.length];
  const cached = meshes.get(index);
  if (cached) return cached;
  const mesh = makeCar(kind, { scale: M });
  meshes.set(index, mesh);
  return mesh;
}

export function paintDetails(details) {
  return details.map((detail, i) => {
    const look = dressed(i * 7.7 + 1.3);
    const paint = BODY_COLOURS[Math.abs(Math.round(detail.x * 31 + detail.z * 17)) % BODY_COLOURS.length];
    const mesh = detail.kind === 'car' ? carMesh(i) : null;
    const draw = (item) => {
      if (item.kind === 'car') {
        const heading = item.heading;
        return carDraw({ p: [item.x, item.z], d: [Math.cos(heading), Math.sin(heading)], heading, mesh, paint });
      }
      if (item.kind === 'person') {
        const heading = item.heading;
        return pedestrian({
          p: [item.x, item.z],
          d: [Math.cos(heading), Math.sin(heading)],
          walked: item.path ? (item.path.speed / M) * now : 0,
          look,
        });
      }
      return { fp: [[item.x - 0.12, item.z - 0.12], [item.x + 0.12, item.z - 0.12], [item.x + 0.12, item.z + 0.12], [item.x - 0.12, item.z + 0.12]], z1: 0.3, svg: tuft(item) };
    };
    // The footprint and top of the figure, so the painter can order it against the Objects without drawing it twice.
    const rest = footprint(detail, mesh, look);
    return {
      key: `detail:${detail.kind}:${i}`,
      at: [detail.x, detail.z, 0.1],
      fp: rest.fp,
      z1: rest.z1,
      live: Boolean(detail.path),
      build: () => draw(placed(detail, now)).svg,
    };
  });
}

function footprint(detail, mesh, look) {
  const { x, z, heading } = detail;
  if (detail.kind === 'car') {
    const cs = Math.cos(heading), sn = Math.sin(heading), n = [-sn, cs];
    const hl = mesh.L / 2, hw = mesh.W / 2;
    return {
      fp: [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [x + cs * hl * a + n[0] * hw * b, z + sn * hl * a + n[1] * hw * b]),
      z1: mesh.H,
    };
  }
  const r = detail.kind === 'person' ? 0.35 * M : 0.12;
  return { fp: [[x - r, z - r], [x + r, z - r], [x + r, z + r], [x - r, z + r]], z1: detail.kind === 'person' ? 1.9 * look.tall * M : 0.3 };
}
