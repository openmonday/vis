// Draws layer L4: the people and cars that travel the street network, in ink.
// These are not session Objects. The movers are placed by the details model and move along their routes over time;
// each is a live stander: the painter asks where it stands now (place) to order it, then paints it at that pose. The
// boats of a real town's harbour stand still, drawn from a retained model.
import { drawNow } from '../../render/ink.js';
import { BODY_COLOURS, CAR_KINDS, M, carDraw, carFootprint, makeCar } from './vehicles.js';
import { dressed, pedestrian, walkerFootprint } from './figures.js';
import { routeAt } from './model.js';
import { boatStander } from './boats.js';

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

// details: { movers, boats }. Returns { movers: [live standers], standers: [still ones] }.
export function paintDetails({ movers, boats = [] }) {
  return { movers: paintMovers(movers), standers: boats.map(boatStander) };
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
