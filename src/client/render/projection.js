/* The drawing core: projection, shading, ink and the 3D primitives, all returning SVG markup.
   Ported from the pocket-city / Colorfigures kit (PolyForm Noncommercial 1.0.0, April Zhu); see NOTICE.md.
   One fixed light, free orthographic camera. Every stroke width is written in model units and rescaled by INK_K
   so that a weight of 1 lands at about 0.83 screen pixels at any zoom.

   Axes: the ground plane is (x, y) and z points up. Our world names its ground axes x and z, so a world point
   (x, z, height) is written [x, z, height] here — the two ground coordinates keep their order, only the names differ. */

/* ---------- palettes ---------- */
export const PALS = {
  mustard: { l: '#f4b829', m: '#d49c1f', d: '#4e4a18' },
  tomato: { l: '#ef6a4c', m: '#cf5038', d: '#4a2219' },
  mint: { l: '#93d3b0', m: '#71b693', d: '#1f4034' },
  cobalt: { l: '#76a0e2', m: '#5a82c6', d: '#1c2948' },
  blush: { l: '#f3a6bb', m: '#d8869c', d: '#4b2430' },
};
export const METAL = { l: '#eef0f0', m: '#c6ccce', d: '#8f989b' };
export const CLEAR = { l: '#e4f2f4', m: '#c4dfe4', d: '#97b9c0' };
export const CERAMIC = { l: '#fbfaf3', m: '#e3e0d2', d: '#bdb8a6' };
export const DARK = { l: '#55504a', m: '#3d3935', d: '#272421' };
export const BOARD = { l: '#e6e1d4', m: '#cfc8b8', d: '#aaa293' };
export const WOOD = { l: '#d9a86c', m: '#bf8a4f', d: '#8e6236' };
export const INK = '#231e16';
export const PLANT_INK = '#231e17';
export const SHADOW = '#41538f';
export const lineOf = (c, plant) => mix(c, '#51465a', plant ? 0.38 : 0.53);

/* ---------- projection ---------- */
const C = Math.cos(Math.PI / 6), S = Math.sin(Math.PI / 6);
let OX = 0, OY = 0;
let RC = [0, 0], RCZ = 0;
export const YAW0 = 45, PITCH0 = Math.atan(1 / Math.SQRT2) * 180 / Math.PI, CAM_K = Math.sqrt(1.5);
let YAW = YAW0, PITCH = PITCH0, CAM_R, CAM_U, CAM_V, CAM_D;
const camBasis = (yaw, pitch) => {
  const t = yaw * Math.PI / 180, p = pitch * Math.PI / 180, ct = Math.cos(t), st = Math.sin(t), cp = Math.cos(p), sp2 = Math.sin(p);
  return { R: [-st, ct, 0], U: [-sp2 * ct, -sp2 * st, cp], V: [cp * ct, cp * st, sp2] }; // R x U = V
};
const CAM_B0 = camBasis(YAW0, PITCH0);
export function setCam(yaw, pitch) {
  YAW = yaw;
  PITCH = Math.max(8, Math.min(78, pitch));
  const b = camBasis(YAW, PITCH);
  CAM_R = b.R; CAM_U = b.U; CAM_V = b.V; CAM_D = CAM_U.map((v) => -v);
}
setCam(YAW0, PITCH0);
export const camera = () => ({ yaw: YAW, pitch: PITCH });

const camDot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
// Maps a world direction into the default view's frame, so vis / tone tests keep working at every angle.
export const rotV = (n) => {
  const r = camDot(n, CAM_R), u = camDot(n, CAM_U), v = camDot(n, CAM_V);
  return [0, 1, 2].map((i) => CAM_B0.R[i] * r + CAM_B0.U[i] * u + CAM_B0.V[i] * v);
};
// The light's ground direction turns with the viewer's yaw only (shadows always fall to the lower left of the screen).
const yawTurn = ([x, y]) => {
  const t = (YAW - YAW0) * Math.PI / 180, c = Math.cos(t), s = Math.sin(t);
  return [x * c - y * s, x * s + y * c];
};
export const P = (x, y, z) => {
  const qx = x - RC[0], qy = y - RC[1], qz = z - RCZ, R = CAM_R, D = CAM_D;
  return [
    CAM_K * (qx * R[0] + qy * R[1] + qz * R[2]) + (RC[0] - RC[1]) * C + OX,
    CAM_K * (qx * D[0] + qy * D[1] + qz * D[2]) + (RC[0] + RC[1]) * S - RCZ + OY,
  ];
};
export const Dv = (x, y, z) => [CAM_K * camDot([x, y, z], CAM_R), CAM_K * camDot([x, y, z], CAM_D)];
// Distance toward the viewer: draw parts with smaller depth first.
export const depthOf = (p) => p[0] * CAM_V[0] + p[1] * CAM_V[1] + p[2] * CAM_V[2];

let pathPrecision = 100;
export const f = (v) => '' + Math.round(v * pathPrecision) / pathPrecision;
export const camRows = () => {
  const R = CAM_R, D = CAM_D, k = CAM_K;
  return [k * R[0], k * R[1], k * R[2], (RC[0] - RC[1]) * C + OX - k * (RC[0] * R[0] + RC[1] * R[1] + RCZ * R[2]),
    k * D[0], k * D[1], k * D[2], (RC[0] + RC[1]) * S - RCZ + OY - k * (RC[0] * D[0] + RC[1] * D[1] + RCZ * D[2])];
};
const dPush = (s, X, Y, st) => {
  if (st.n++ === 0) { st.x = X; st.y = Y; return s + 'M' + X / pathPrecision + ' ' + Y / pathPrecision; }
  const dx = (X - st.x) / pathPrecision, dy = (Y - st.y) / pathPrecision;
  st.x = X; st.y = Y;
  return s + 'l' + dx + (dy < 0 ? '' : ' ') + dy;
};
// A path in model units: the first point absolute, then each point as a step from the one before. WOBBLE adds the
// hand-drawn tremor, subdivided so it reads as a wavering line and not as a snapped vertex.
export const pdR = (rw, pts, close = true) => {
  if (!pts.length) return '';
  const state = { n: 0, x: 0, y: 0 }, amp = WOBBLE * UPX * 0.26;
  let result = '';
  const vertex = (x, y, z) => {
    const X = x * rw[0] + y * rw[1] + z * rw[2] + rw[3] + amp * Math.sin(x * 0.87 + z * 0.43);
    const Y = x * rw[4] + y * rw[5] + z * rw[6] + rw[7] + amp * Math.sin(y * 0.93 - z * 0.52);
    result = dPush(result, Math.round(X * pathPrecision), Math.round(Y * pathPrecision), state);
  };
  vertex(...pts[0]);
  for (let i = 1; i < pts.length + (close ? 1 : 0); i++) {
    const a = pts[i - 1], b = pts[i % pts.length], dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
    const span = Math.max(Math.abs(dx * rw[0] + dy * rw[1] + dz * rw[2]), Math.abs(dx * rw[4] + dy * rw[5] + dz * rw[6]));
    const steps = amp ? Math.min(10, Math.ceil(span / (18 * UPX))) : 1;
    for (let j = 1; j < steps; j++) { const t = j / steps; vertex(a[0] + dx * t, a[1] + dy * t, a[2] + dz * t); }
    if (i < pts.length) vertex(...b);
  }
  return close ? result + 'Z' : result;
};
export const pd = (pts, close = true) => pdR(camRows(), pts, close);
const camMix = (w) => {
  const B = CAM_B0, a = camDot(w, B.R), b = camDot(w, B.U), c = camDot(w, B.V);
  return [CAM_R[0] * a + CAM_U[0] * b + CAM_V[0] * c, CAM_R[1] * a + CAM_U[1] * b + CAM_V[1] * c, CAM_R[2] * a + CAM_U[2] * b + CAM_V[2] * c];
};
export const visRow = () => camMix([1, 1, 1]);
export const litRow = () => camMix(L);
export const sp = (pts) => 'M' + pts.map((q) => f(q[0]) + ' ' + f(q[1])).join('L') + 'Z';

/* ---------- 2D shapes in a plane's (u, v) coords (v up), mapped to 3D ---------- */
export const arcUV = (cu, cv, r, a0, a1, n = 7) => {
  const o = [];
  for (let i = 0; i <= n; i++) { const a = (a0 + (a1 - a0) * i / n) * Math.PI / 180; o.push([cu + r * Math.cos(a), cv + r * Math.sin(a)]); }
  return o;
};
export const rectUV = (u0, v0, u1, v1) => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
export const rrUV = (u0, v0, u1, v1, r, n = 7) => r <= 0 ? rectUV(u0, v0, u1, v1) : [
  ...arcUV(u1 - r, v0 + r, r, -90, 0, n), ...arcUV(u1 - r, v1 - r, r, 0, 90, n),
  ...arcUV(u0 + r, v1 - r, r, 90, 180, n), ...arcUV(u0 + r, v0 + r, r, 180, 270, n)];
export const ellUV = (cu, cv, ru, rv, n = 24) => Array.from({ length: n }, (_, i) => {
  const a = i / n * 2 * Math.PI;
  return [cu + ru * Math.cos(a), cv + rv * Math.sin(a)];
});
export const PX = (x) => ([u, v]) => [x, u, v]; // plane x = const (u = y, v = z)
export const PY = (y) => ([u, v]) => [u, y, v]; // plane y = const (u = x, v = z)
export const PZ = (z) => ([u, v]) => [u, v, z]; // horizontal plane z = const (u = x, v = y)
export const on = (plane, uv) => uv.map(plane);

export const camV = () => CAM_V;

/* ---------- vectors + shading ---------- */
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const norm = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
export const SUN = norm([-0.47, -0.63, 0.91]);
export const avg = (ps) => ps.reduce((s, p) => [s[0] + p[0] / ps.length, s[1] + p[1] / ps.length, s[2] + p[2] / ps.length], [0, 0, 0]);
export const vis = (n) => { const r = rotV(n); return r[0] + r[1] + r[2] > 1e-6; };
export const facing = vis;

export const SHADOW_K = 0.85, SHADOW_LEN = 0.45;
export let L = [0, 0, 1], SH = [0, 0];
export function setLight(deg) {
  const a = deg * Math.PI / 180;
  SH = [SHADOW_K * Math.cos(a), SHADOW_K * Math.sin(a)];
  L = norm([-SH[0], -SH[1], 1]);
}
setLight(112);
export const LIN = norm([0.6, 0.2, 1]);

const SOFT = 0.18;
const step3 = (d, hi, lo, m) => {
  const ss = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
  const a = ss(hi - SOFT, hi + SOFT, d), b = ss(lo - SOFT, lo + SOFT, d);
  return a >= 1 ? m.l : b <= 0 ? m.d : a > 0 ? mix(m.m, m.l, a) : b < 1 ? mix(m.d, m.m, b) : m.m;
};
export const tone = (n, m) => step3(dot(n, SUN), 0.28, -0.30, m); // exterior, follows the sun
export const toneI = (n, m) => step3(dot(n, SUN), 0.54, -0.08, m); // interior / props

const MIX_MEMO = new Map();
export const mix = (a, b, t) => {
  const k = a + b + t;
  let r = MIX_MEMO.get(k);
  if (r === undefined) {
    if (MIX_MEMO.size > 60000) MIX_MEMO.clear();
    r = '#' + [1, 3, 5].map((i) => Math.round(parseInt(a.substr(i, 2), 16) * (1 - t) + parseInt(b.substr(i, 2), 16) * t).toString(16).padStart(2, '0')).join('');
    MIX_MEMO.set(k, r);
  }
  return r;
};
export const matOf = (hex) => ({ l: hex, m: mix(hex, '#000000', 0.16), d: mix(hex, '#000000', 0.42) });
export const soft = (c) => ({ l: c, m: mix(c, '#887997', 0.18), d: mix(c, '#705f81', 0.33) });
export const ease = (t) => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;

/* ---------- drawing primitives (all return SVG markup) ---------- */
export const ink = (d, w = 1.0) => `<path d="${d}" fill="none" stroke="${INK}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"/>`;
export const fill = (d, c, extra = '') => `<path d="${d}" fill="${c}" ${extra}/>`;
export const face = (d, c) => `<path d="${d}" fill="${c}" stroke="${c}" stroke-width=".7" stroke-linejoin="round"/>`;
// A filled shape and its outline as one element. The stroke #231e15 is the marker the painter turns into a line
// derived from the fill, which is what paints the fill and its ink in one pass.
export const shape = (pts, c, w = 0.9) => {
  const d = pd(pts);
  return w ? `<path d="${d}" fill="${c}" stroke="${INK}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"/>` : fill(d, c);
};
export const line = (pts, w = 0.9) => ink(pd(pts, false), w);
// A stroked polyline with an explicit stroke width, used for ridges, eaves and road casings.
export const edge = (a, b, c, width) => `<path d="${pd([a, b], false)}" fill="none" stroke="${c}" style="stroke-width:${f(width)}"/>`;

// Loft between two rings of equal length (closed). colour(n) picks each strip's fill; flip = seen from inside.
export function loft(A, B, colour, flip = false) {
  const n = A.length, cen = avg(A.concat(B));
  let s = '';
  for (let i = 0; i < n; i++) {
    const a0 = A[i], a1 = A[(i + 1) % n], b1 = B[(i + 1) % n], b0 = B[i];
    let nr = norm(cross(sub(a1, a0), sub(b0, a0)));
    if (!isFinite(nr[0])) continue;
    if (dot(nr, sub(avg([a0, a1, b1, b0]), cen)) < 0) nr = nr.map((v) => -v);
    if (flip) nr = nr.map((v) => -v);
    if (vis(nr)) s += face(pd([a0, a1, b1, b0]), colour(nr));
  }
  return s;
}
export function hull(pts) {
  pts = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], up = [];
  for (const p of pts) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
  for (const p of pts.reverse()) { while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
  lo.pop(); up.pop();
  return lo.concat(up);
}
const INK_REF_VB = 585;
// Silhouette ink, weighted by how thick the part is on screen (like a hand inker): the w you pass is the most it gets.
export const hullInk = (pts3, w = 1.4) => {
  const h = hull(pts3.map((p) => P(...p)));
  let a = 0, per = 0;
  for (let i = 0; i < h.length; i++) {
    const p = h[i], q = h[(i + 1) % h.length];
    a += p[0] * q[1] - q[0] * p[1];
    per += Math.hypot(q[0] - p[0], q[1] - p[1]);
  }
  const thick = per ? Math.abs(a) / per / (INK_K * INK_REF_VB) : 0;
  return ink(sp(h), Math.min(w, 0.9 + 20 * thick));
};
// Axis-aligned box: only the faces that face the viewer, shaded, each outlined.
export function box(x0, y0, z0, x1, y1, z1, m, shade = toneI, w = 0.9) {
  const F = [
    [[0, 1, 0], [[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]]],
    [[1, 0, 0], [[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]]],
    [[0, -1, 0], [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]]],
    [[-1, 0, 0], [[x0, y0, z0], [x0, y1, z0], [x0, y1, z1], [x0, y0, z1]]],
    [[0, 0, 1], [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]]],
  ];
  return F.filter(([n]) => vis(n)).map(([n, q]) => shape(q, shade(n, m), w)).join('');
}
// Vertical cylinder (axis z) centred (x, y), radius r from z0 to z1, with its cap.
export function cyl(x, y, z0, z1, r, m, shade = toneI, w = 1.2, n = 24) {
  const A = on(PZ(z0), ellUV(x, y, r, r, n)), B = on(PZ(z1), ellUV(x, y, r, r, n));
  return loft(A, B, (nr) => shade(nr, m)) + fill(pd(B), shade([0, 0, 1], m)) + hullInk([...A, ...B], w) + ink(pd(B), w * 0.8);
}
// Cast shadow of an outline, pushed along the light onto z = z0.
export const castShadow = (pts3, z0 = 0, clip = null) => {
  const k = SHADOW_LEN / SHADOW_K, [sx, sy] = yawTurn(SH);
  const s = fill(sp(hull(pts3.map(([x, y, z]) => P(x + (z - z0) * sx * k, y + (z - z0) * sy * k, z0)))), SHADOW);
  return clip ? clipTo(clip, s) : s;
};

// The ground shadow of an upright shape: its footprint ring (ground points [x, y]) and the same ring lifted to
// `height`, pushed away from the sun and laid on the ground; the hull of both. The sun stands still in the world, as
// it does for the shading (SUN), so a shadow does not turn with the camera.
const SHADOW_DIR = (() => { const l = Math.hypot(SUN[0], SUN[1]); return [-SUN[0] / l, -SUN[1] / l]; })();
export function groundShadow(ring, height, top = ring) {
  const k = SHADOW_LEN * height;
  return hull([...ring, ...top.map(([x, y]) => [x + SHADOW_DIR[0] * k, y + SHADOW_DIR[1] * k])]);
}

let _clipN = 0;
export const clipTo = (pts3, inner) => {
  const id = 'k' + (++_clipN);
  return `<clipPath id="${id}"><path d="${pd(pts3)}"/></clipPath><g clip-path="url(#${id})">${inner}</g>`;
};

/* ---------- constant on-screen line weight ---------- */
let INK_K = 1, UPX = 1, WOBBLE = 0;
export const inkK = () => INK_K;
export const unitsPerPx = () => UPX;

let VIEW_BOX = null, PPU = 1, PAINT_SCALE = 1;
export const viewBox = () => VIEW_BOX;

// Everything a retained model needs to paint at the current camera (ink.js): the projection rows, the scale, the ink
// width and the drawing's size.
export const viewOf = () => ({
  rows: camRows(), ppu: PPU, unitsPerPx: UPX, inkK: INK_K, paintScale: PAINT_SCALE, size: VIEW_BOX,
  yaw: YAW, pitch: PITCH, dpr: PAINT_SCALE / PPU,
});
// Culling: is this footprint of a vertical prism entirely off the frame?
export const offView = (fp, z0, z1, m = 8) => {
  if (!VIEW_BOX) return false;
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (const q of fp) for (const z of [z0, z1]) {
    const [X, Y] = P(q[0], q[1], z);
    if (X < x0) x0 = X; if (X > x1) x1 = X; if (Y < y0) y0 = Y; if (Y > y1) y1 = Y;
  }
  return x1 < -m || y1 < -m || x0 > VIEW_BOX[0] + m || y0 > VIEW_BOX[1] + m;
};

// Runs fn with the camera turned to yaw and pitch at a scale of ppu screen pixels per drawing unit, the world point
// `origin` at the drawing's origin, and no culling; then puts the camera back. Used to draw a sprite once for a range
// of nearby views (sprites.js).
export function withView({ yaw, pitch, ppu, dpr, origin }, fn) {
  const saved = { YAW, PITCH, RC, RCZ, OX, OY, VIEW_BOX, PPU, PAINT_SCALE, UPX, INK_K, WOBBLE, pathPrecision };
  setCam(yaw, pitch);
  RC = [0, 0]; RCZ = 0; OX = 0; OY = 0;
  const [ox, oy] = P(...origin);
  OX = -ox; OY = -oy;
  VIEW_BOX = null; PPU = ppu; PAINT_SCALE = ppu * dpr; UPX = 1 / ppu; INK_K = 0.83 / ppu; WOBBLE = 0;
  pathPrecision = 1000;
  try {
    return fn();
  } finally {
    ({ RC, RCZ, OX, OY, VIEW_BOX, PPU, PAINT_SCALE, UPX, INK_K, WOBBLE, pathPrecision } = saved);
    setCam(saved.YAW, saved.PITCH);
  }
}

// Sets the camera, the zoom and the canvas size for one paint. Returns what the painter needs:
// the viewBox in model units and the device pixels per model unit.
// bounds: { minX, maxX, minZ, maxZ } of the world; target: the ground point the camera turns about;
// zoom: 1 fits the whole world in the frame with a margin.
// The pixels per drawing unit that fit a ground rectangle into a width by height area, at the current camera angles.
export function fitScale({ minX, maxX, minZ, maxZ }, width, height) {
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (const [x, z] of [[minX, minZ], [maxX, minZ], [minX, maxZ], [maxX, maxZ]]) {
    const [sx, sy] = Dv(x, z, 0);
    if (sx < x0) x0 = sx; if (sx > x1) x1 = sx;
    if (sy < y0) y0 = sy; if (sy > y1) y1 = sy;
  }
  return Math.min(width / Math.max(x1 - x0, 1e-6), height / Math.max(y1 - y0, 1e-6));
}

// inset: the css pixels on each side that page controls cover. The world is fitted to, and centred in, the rest of
// the canvas; it is still drawn under the controls.
export function setViewport({
  width, height, dpr, yaw, pitch, target, bounds, zoom = 1, wobble = 0.55, inset = { left: 0, top: 0, right: 0, bottom: 0 },
}) {
  setCam(yaw, pitch);
  RC = [0, 0]; RCZ = 0; OX = 0; OY = 0;
  const freeW = Math.max(1, width - inset.left - inset.right), freeH = Math.max(1, height - inset.top - inset.bottom);
  const fit = fitScale(bounds, freeW, freeH) * 0.9;
  const ppu = Math.max(fit * zoom, 0.05);
  const vbW = width / ppu, vbH = height / ppu;
  RC = [target[0], target[1]];
  OX = (inset.left + freeW / 2) / ppu - (RC[0] - RC[1]) * C;
  OY = (inset.top + freeH / 2) / ppu - (RC[0] + RC[1]) * S;
  VIEW_BOX = [vbW, vbH];
  PPU = ppu;
  PAINT_SCALE = ppu * dpr;
  UPX = 1 / ppu;
  INK_K = 0.83 / ppu;
  WOBBLE = wobble;
  pathPrecision = ppu * dpr > 16 ? 1000 : 100;
  return {
    vbW, vbH, ppu, paintScale: ppu * dpr, inkK: INK_K, unitsPerPx: UPX,
    focus: [inset.left + freeW / 2, inset.top + freeH / 2], freeSize: [freeW, freeH],
  };
}
