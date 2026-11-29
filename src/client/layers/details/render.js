// Draws layer L4: the people and cars that travel the road network, in ink.
// These are not session Objects: they are placed by the details model and move along their routes over time.
import { BODY_COLOURS, CAR_KINDS, M, carDraw, makeCar } from './vehicles.js';
import { dressed, pedestrian } from './figures.js';
import { routeAt } from './model.js';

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
      const heading = item.heading;
      return pedestrian({
        p: [item.x, item.z],
        d: [Math.cos(heading), Math.sin(heading)],
        walked: (item.path.speed / M) * now,
        look,
      });
    };
    // The footprint and top of the figure, so the painter can order it against the Objects without drawing it twice.
    // The footprint and depth follow the pose at the current time, so a moving detail is ordered where it stands.
    const pose = placed(detail, now);
    const rest = footprint(pose, mesh, look);
    return {
      key: `detail:${detail.kind}:${i}`,
      at: [pose.x, pose.z, 0.1],
      fp: rest.fp,
      z1: rest.z1,
      live: true,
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
  const r = 0.35 * M;
  return { fp: [[x - r, z - r], [x + r, z - r], [x + r, z + r], [x - r, z + r]], z1: 1.9 * look.tall * M };
}
