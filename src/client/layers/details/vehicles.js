/* The ink cars: a mesh built once in the car's own frame (x forward, y left, z up, origin on the road under its
   middle), a few convex solids drawn in layers — each solid's visible faces in three soft tones, then the details
   that lie on those faces: windows, shutters, wheel arches, tyres, lights, plates. A paint only turns and projects it.
   Ported from the pocket-city kit (PolyForm Noncommercial 1.0.0, April Zhu); see NOTICE.md. */
import {
  avg, dot, mix, sub, tone, vis,
} from '../../render/projection.js';

// Every dimension below is in metres; M turns a metre into a world unit, so a car stands in proportion to a building.
export const M = 0.16;

const V_GLASS = { l: '#d3e8f2', m: '#a6c9da', d: '#7fa3b8' }, V_TYRE = { l: '#4c484e', m: '#3a373c', d: '#29272b' };
const V_HUB = { l: '#e6e8ea', m: '#c6cacd', d: '#a0a5aa' }, V_DARK = { l: '#5e5c63', m: '#4a484f', d: '#35333a' };
const V_HEAD = { l: '#fff6d6', m: '#f1e6bd', d: '#d9cc9f' }, V_TAIL = { l: '#c9473c', m: '#b23d34', d: '#8f3029' };
const V_BRAKE = { l: '#ff5a44', m: '#f2493a', d: '#d63b2f' };
// The kit's default body colours (city.js: CITY.vehicles.colours), used until a data file overrides them.
export const BODY_COLOURS = ['#d48a79', '#eff0da', '#90b7ab', '#a5afcb', '#4b4b55', '#f2f2ee'];
export const vMat = (hex) => ({ l: hex, m: mix(hex, '#8a74a8', 0.16), d: mix(hex, '#54467e', 0.34) });

const vNewell = (pts) => {
  let x = 0, y = 0, z = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    x += (a[1] - b[1]) * (a[2] + b[2]); y += (a[2] - b[2]) * (a[0] + b[0]); z += (a[0] - b[0]) * (a[1] + b[1]);
  }
  const l = Math.hypot(x, y, z);
  return l ? [x / l, y / l, z / l] : null;
};

// A convex solid lofted between two rings of equal length; capA, capB and strip(i) give the materials.
function vLoft(A, B, capA, capB, strip, layer = 0) {
  const cen = avg(A.concat(B)), S = { faces: [], det: [], layer, cen };
  const add = (pts, m) => {
    if (!m) return;
    let n = vNewell(pts);
    if (!n) return;
    if (dot(n, sub(avg(pts), cen)) < 0) n = n.map((v) => -v);
    S.faces.push({ pts, n, m });
  };
  add(A, capA); add(B, capB);
  for (let i = 0; i < A.length; i++) { const j = (i + 1) % A.length; add([A[i], A[j], B[j], B[i]], strip(i)); }
  return S;
}
const vBox = (x0, x1, y0, y1, z0, z1, m, layer) => {
  const r = (z) => [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]];
  return vLoft(r(z0), r(z1), m, m, () => m, layer);
};
// A detail lying on a face of solid S: out is roughly its outward direction; line: an open stroke.
const vDet = (S, pts, m, out, o = {}) => {
  let n = o.line ? out : vNewell(pts);
  if (dot(n, out) < 0) n = n.map((v) => -v);
  S.det.push({ pts, n, m, ...o });
};
const vRing = (cx, cz, r, n, y, a0 = 0, a1 = Math.PI * 2) => Array.from({ length: n }, (_, i) => {
  const a = a0 + (a1 - a0) * i / (a1 === Math.PI * 2 ? n : n - 1);
  return [cx + Math.cos(a) * r, y, cz + Math.sin(a) * r];
});

// Sizes are real: length, width, height, wheelbase, wheel radius, in metres. hood/windscreen/roof/rear glass shape
// the side view; win lists the side windows as shares of the glasshouse.
const CAR_TYPES = {
  small: { L: 3.60, W: 1.65, H: 1.50, hood: 0.70, ws: 0.70, roof: 1.50, rg: 0.50, belt: 0.98, nose: 0.80, tail: 0.96, wb: 2.42, r: 0.30, zb: 0.17, win: [[0, 0.5], [0.55, 1]] },
  hatch: { L: 4.28, W: 1.79, H: 1.46, hood: 1.05, ws: 0.75, roof: 1.75, rg: 0.55, belt: 0.98, nose: 0.80, tail: 0.96, wb: 2.63, r: 0.32, zb: 0.16, win: [[0, 0.4], [0.45, 0.78], [0.82, 1]] },
  sedan: { L: 4.67, W: 1.81, H: 1.46, hood: 1.15, ws: 0.80, roof: 1.30, rg: 0.65, belt: 0.98, nose: 0.80, tail: 0.95, wb: 2.70, r: 0.32, zb: 0.16, win: [[0, 0.47], [0.52, 1]] },
  estate: { L: 4.77, W: 1.83, H: 1.50, hood: 1.10, ws: 0.80, roof: 2.15, rg: 0.45, belt: 0.98, nose: 0.80, tail: 0.97, wb: 2.79, r: 0.32, zb: 0.16, win: [[0, 0.36], [0.4, 0.7], [0.74, 1]] },
  suv: { L: 4.60, W: 1.86, H: 1.68, hood: 1.00, ws: 0.65, roof: 2.25, rg: 0.35, belt: 1.10, nose: 0.98, tail: 1.08, wb: 2.70, r: 0.37, zb: 0.24, win: [[0, 0.4], [0.45, 0.78], [0.82, 1]] },
  mpv: { L: 5.20, W: 1.88, H: 1.78, hood: 0.95, ws: 0.85, roof: 2.95, rg: 0.25, belt: 1.05, nose: 0.95, tail: 1.03, wb: 3.09, r: 0.35, zb: 0.2, win: [[0, 0.3], [0.34, 0.66], [0.7, 1]] },
  van: { L: 4.50, W: 1.80, H: 1.85, hood: 0.75, ws: 0.70, roof: 2.85, rg: 0.06, belt: 1.05, nose: 0.98, tail: 1.03, wb: 2.68, r: 0.33, zb: 0.2, win: [[0, 0.27]] },
};
export const CAR_KINDS = Object.keys(CAR_TYPES);

// makeCar(type, { plate, sign, scale }): a mesh in the car's own frame, scaled from metres into world units.
export function makeCar(type, { plate = '#f2f2ee', frontPlate = plate, sign = null, scale = M } = {}) {
  const raw = CAR_TYPES[type] || CAR_TYPES.hatch;
  const T = {};
  for (const [key, value] of Object.entries(raw)) T[key] = Array.isArray(value) ? value : value * scale;
  const { L, W, H, belt, nose, tail, r, zb } = T, hw = W / 2;
  const xN = L / 2, xT = -L / 2, xC = xN - T.hood, xRF = xC - T.ws, xRR = xRF - T.roof, xRG = xRR - T.rg;
  const s = scale; // the profile offsets below are written in metres: s turns them into world units
  const prof = [[xT + 0.1 * s, zb], [xN - 0.15 * s, zb], [xN, zb + 0.18 * s], [xN, nose - 0.1 * s], [xN - 0.18 * s, nose], [xC, belt], [xRG, belt], [xT + 0.08 * s, tail], [xT, tail - 0.12 * s], [xT, zb + 0.15 * s]];
  const side = (y) => prof.map(([x, z]) => [x, y, z]);
  const body = vLoft(side(hw), side(-hw), 'paint', 'paint', () => 'paint', 0);
  // the glasshouse narrows toward the roof: windscreen, roof, rear glass
  const wb = hw - 0.04 * s, wt = hw - 0.2 * s;
  const gh = (y) => [[xC, y * wb, belt], [xRF, y * wt, H], [xRR, y * wt, H], [xRG, y * wb, belt]];
  const glass = vLoft(gh(1), gh(-1), 'paint', 'paint', (i) => (i === 0 || i === 2 ? 'glass' : 'paint'), 1);
  const mesh = { solids: [body, glass], L, W, H };
  const ox = (L - T.wb) * 0.48, xf = xN - ox, xr = xf - T.wb;
  for (const sg of [1, -1]) {
    const y = sg * (hw + 0.004 * s), out = [0, sg, 0];
    const B0 = [xC - 0.14 * s, belt + 0.05 * s], B1 = [xRG + 0.1 * s, belt + 0.05 * s];
    const T0 = [xRF - 0.06 * s, H - 0.07 * s], T1 = [xRR + 0.06 * s, H - 0.07 * s];
    const at = ([x, z]) => [x, sg * (wb + (wt - wb) * (z - belt) / (H - belt) + 0.004 * s), z];
    const lp = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
    for (const [a, b] of T.win) vDet(glass, [lp(B0, B1, a), lp(T0, T1, a), lp(T0, T1, b), lp(B0, B1, b)].map(at), 'glass', [0, sg, 0.3]);
    // door shut lines, wheel arches, tyres and hubs
    const doors = [xC - 0.04 * s, ...T.win.slice(0, -1).map(([, b], i) => xC + (xRG - xC) * ((b + T.win[i + 1][0]) / 2))];
    for (const x of doors.slice(0, type === 'van' ? 1 : 3)) vDet(body, [[x, y, zb + 0.1 * s], [x, y, belt - 0.02 * s]], 'line', out, { line: true });
    for (const x of [xf, xr]) {
      const R = r + 0.07 * s, arc = vRing(x, r, R, 9, y, 0, Math.PI);
      vDet(body, [[x + R, y, zb], ...arc, [x - R, y, zb]], 'arch', out);
      vDet(body, vRing(x, r, r, 14, y + sg * 0.01 * s), 'tyre', out);
      vDet(body, vRing(x, r, r * 0.56, 10, y + sg * 0.02 * s), 'hub', out);
    }
  }
  // front: headlights and a grille; back: tail lights and the plate
  const fq = (y0, y1, z0, z1, x) => [[x, y0, z0], [x, y1, z0], [x, y1, z1], [x, y0, z1]];
  for (const sg of [1, -1]) {
    vDet(body, fq(sg * (hw - 0.12 * s), sg * (hw - 0.46 * s), nose - 0.26 * s, nose - 0.13 * s, xN + 0.004), 'head', [1, 0, 0]);
    vDet(body, fq(sg * (hw - 0.08 * s), sg * (hw - 0.4 * s), tail - 0.36 * s, tail - 0.2 * s, xT - 0.004), 'tail', [-1, 0, 0]);
  }
  vDet(body, fq(-0.36 * s, 0.36 * s, zb + 0.26 * s, nose - 0.3 * s, xN + 0.004), 'dark', [1, 0, 0]);
  vDet(body, fq(-0.26 * s, 0.26 * s, zb + 0.3 * s, zb + 0.42 * s, xT - 0.004), vMat(plate), [-1, 0, 0]);
  vDet(body, fq(-0.22 * s, 0.22 * s, zb + 0.25 * s, zb + 0.36 * s, xN + 0.006), vMat(frontPlate), [1, 0, 0]);
  if (sign) {
    const xm = (xRF + xRR) / 2 + 0.1 * s;
    mesh.solids.push(vBox(xm - 0.16 * s, xm + 0.16 * s, -0.32 * s, 0.32 * s, H, H + 0.17 * s, vMat(sign), 2));
  }
  return mesh;
}

// Keep the part of a polygon (or an open line) with lo <= x <= hi.
const vClip = (pts, lo, hi, open) => {
  const cut = (P0, keep, xv) => {
    const out = [], n = P0.length;
    for (let i = 0; i < (open ? n - 1 : n); i++) {
      const a = P0[i], b = P0[(i + 1) % n], ia = keep(a[0]), ib = keep(b[0]);
      if (ia) out.push(a);
      if (ia !== ib) { const k = (xv - a[0]) / (b[0] - a[0]); out.push([xv, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]); }
    }
    if (open && keep(P0[n - 1][0])) out.push(P0[n - 1]);
    return out;
  };
  let r = pts;
  if (lo > -1e8) r = cut(r, (x) => x >= lo, lo);
  if (r.length && hi < 1e8) r = cut(r, (x) => x <= hi, hi);
  return r;
};

// drawVehicle(sketch, mesh, { c, d, z, mats, w }): records the car into a sketch for the current camera. c is the
// centre on the road, d the unit heading, mats fills in named materials.
export function drawVehicle(sketch, mesh, { c, d, z = 0, mats = {}, lo = -1e9, hi = 1e9, w = 0.45 }) {
  const MAT = { glass: V_GLASS, tyre: V_TYRE, hub: V_HUB, dark: V_DARK, arch: V_DARK, head: V_HEAD, tail: V_TAIL, ...mats };
  const W3 = (p) => [c[0] + d[0] * p[0] - d[1] * p[1], c[1] + d[1] * p[0] + d[0] * p[1], z + p[2]];
  const WN = (n) => [d[0] * n[0] - d[1] * n[1], d[1] * n[0] + d[0] * n[1], n[2]];
  const mat = (m) => (typeof m === 'string' ? MAT[m] : m);
  const sol = mesh.solids.map((S) => ({ S, dep: Math.hypot(...sub(W3(S.cen), [0, 0, 0])) })).sort((a, b) => a.S.layer - b.S.layer || a.dep - b.dep);
  for (const { S } of sol) {
    for (const F of S.faces) {
      const n = WN(F.n);
      if (!vis(n)) continue;
      const q = vClip(F.pts, lo, hi);
      if (q.length > 2) sketch.shape(q.map(W3), tone(n, mat(F.m)), w);
    }
    for (const D of S.det) {
      const n = WN(D.n);
      if (!D.both && !vis(n)) continue;
      const q = vClip(D.pts, lo, hi, D.line);
      if (q.length < 2) continue;
      if (D.line) sketch.line(q.map(W3), w * 0.7);
      else if (q.length > 2) sketch.shape(q.map(W3), tone(vis(n) ? n : n.map((v) => -v), mat(D.m)), w * 0.7);
    }
  }
}

// The footprint of a car standing at p with heading d, which the painter orders it by.
export function carFootprint({ p, d, mesh }) {
  const n = [-d[1], d[0]], hl = mesh.L / 2, hw = mesh.W / 2;
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [
    p[0] + d[0] * hl * a + n[0] * hw * b, p[1] + d[1] * hl * a + n[1] * hw * b,
  ]);
}

// One car on the road, recorded into a sketch: the mesh in its paint.
export function carDraw(sketch, { p, d, mesh, paint }) {
  drawVehicle(sketch, mesh, { c: p, d, z: 0, mats: { paint: vMat(paint) }, w: 0.5 });
}
