/* The ink building: a ground plan (rectangle, L or notch) with its walls painted as elevations — storey bands, framed
   windows with a glint and glazing bars, a door, a shopfront with an awning for a shop or a cafe, a stone base — then
   the roof with its tiles, ridge and chimney. The building is drawn in its own frame (x along its length, y across it,
   z up) and turned onto the ground by `turn`, so a building on a street faces the road.
   The elevation vocabulary follows the pocket-city kit (PolyForm Noncommercial 1.0.0, April Zhu); see NOTICE.md. */
import {
  CERAMIC, DARK, Dv, INK, METAL, P as project, castShadow, dot, edge, mix, norm, pd, shape, sub, tone, unitsPerPx, vis,
} from '../../../../app/projection.js';
import { hasShopfront } from '../../../../world/use.js';

// Maps the building's frame onto the ground: a local point [a, b, h] lands at [x + ..., z + ..., h], and a normal turns
// with it. The turn keeps the handedness, so the faces keep their outward sides.
export function frameOf({ x, z, turn = 0 }) {
  const c = Math.cos(turn), s = Math.sin(turn);
  return {
    W: ([a, b, h]) => [x + a * c - b * s, z + a * s + b * c, h],
    N: ([a, b, h]) => [a * c - b * s, a * s + b * c, h],
  };
}

// The walls of a ring (local, counter-clockwise): each edge with its outward normal (local) and its length.
function faces(ring) {
  const area = ring.reduce((s, p, i) => {
    const q = ring[(i + 1) % ring.length];
    return s + p[0] * q[1] - q[0] * p[1];
  }, 0);
  const sign = area >= 0 ? 1 : -1;
  return ring.map((a, i) => {
    const b = ring[(i + 1) % ring.length];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const u = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
    return { a, b, n: [u[1] * sign, -u[0] * sign, 0], len };
  }).filter((face) => face.len > 0.05);
}

const at = (face, u, h) => [
  face.a[0] + (face.b[0] - face.a[0]) / face.len * u,
  face.a[1] + (face.b[1] - face.a[1]) / face.len * u,
  h,
];
const rect = (face, u0, h0, u1, h1) => [at(face, u0, h0), at(face, u1, h0), at(face, u1, h1), at(face, u0, h1)];

// One framed window. The bars are skipped when the pane is too small to show them.
function window_(g, face, u, h, w, hh, P, bars) {
  const trim = 0.012;
  let s = g.S(rect(face, u - trim, h - trim, u + w + trim, h + hh + trim), P.frame, 0.9);
  s += g.S(rect(face, u, h, u + w, h + hh), P.glass, 0.7);
  // a glint: a pale facet across the upper-left of the pane
  s += g.S([at(face, u, h), at(face, u + w * 0.42, h), at(face, u + w * 0.14, h + hh), at(face, u, h + hh)], mix(P.glass, CERAMIC.l, 0.55), 0);
  if (bars) {
    s += g.S(rect(face, u + w * 0.5 - 0.007, h, u + w * 0.5 + 0.007, h + hh), P.trim, 0.35);
    s += g.S(rect(face, u, h + hh * 0.62, u + w, h + hh * 0.62 + 0.007), P.trim, 0.35);
  }
  return s;
}

// The elevation of one wall: base course, storey bands, windows, a door, and a shopfront when the wall carries one.
function elevation(g, face, P, { wallH, floors, shop, bays, detail }) {
  const floorH = wallH / floors;
  let s = '';
  // stone base and a band under the eaves
  s += g.S(rect(face, 0, 0, face.len, Math.min(floorH * 0.34, wallH * 0.16)), P.stone, 0.8);
  s += g.S(rect(face, 0, wallH - floorH * 0.12, face.len, wallH), P.trim, 0.8);
  const shopH = shop ? floorH * 0.94 : 0;
  const bay = face.len / bays;
  const winW = Math.min(bay * 0.52, floorH * 0.62), winH = floorH * 0.44;
  for (let j = 0; j < floors; j++) {
    const base = j * floorH;
    if (j > 0) s += g.S(rect(face, 0, base - floorH * 0.05, face.len, base), mix(P.trim, P.wall, 0.4), 0.6);
    if (j === 0 && shop) continue;
    for (let i = 0; i < bays; i++) {
      const u = i * bay + (bay - winW) / 2;
      if (j === 0) {
        const door = i === Math.floor(bays / 2) || bays === 1;
        const dw = Math.min(bay * 0.42, 0.3), dx = u + (winW - dw) / 2;
        s += g.S(rect(face, dx - 0.014, 0, dx + dw + 0.014, floorH * 0.62), P.trim, 0.9);
        s += g.S(rect(face, dx, 0, dx + dw, floorH * 0.58), P.door, 0.8);
        s += g.S(rect(face, dx + dw * 0.58, floorH * 0.24, dx + dw * 0.86, floorH * 0.34), P.glass, 0);
        if (!door) s += window_(g, face, u, floorH * 0.24, winW, winH, P, g.detail);
      } else s += window_(g, face, u, base + floorH * 0.28, winW, winH, P, g.detail);
    }
  }
  if (shop) {
    // a lit shopfront: fascia band, glazing, mullions, and goods on the shelves behind the glass
    s += g.S(rect(face, 0, 0, face.len, shopH), mix(P.fascia, CERAMIC.l, 0.1), 0.8);
    for (let i = 0; i < bays; i++) {
      const u = i * bay + bay * 0.1;
      s += g.S(rect(face, u, shopH * 0.16, u + bay * 0.8, shopH * 0.68), mix(P.glass, CERAMIC.l, 0.35), 0.7);
      s += g.S(rect(face, u + bay * 0.33, shopH * 0.16, u + bay * 0.37, shopH * 0.68), P.trim, 0);
    }
    s += g.S(rect(face, 0, shopH * 0.7, face.len, shopH * 0.86), P.ink, 0.7);
  }
  return s;
}

// A shopfront's awning: a slab over the wall, its top lighter than its underside.
function awning(g, face, P, height, depth) {
  const u0 = 0.04, u1 = face.len - 0.04;
  const top = [at(face, u0, height), at(face, u1, height), at(face, u1, height - depth * 0.5), at(face, u0, height - depth * 0.5)];
  const outer = top.map(([x, y, h]) => [x + face.n[0] * depth, y + face.n[1] * depth, h]);
  return g.S(top, mix(P.awning, CERAMIC.l, 0.08), 0.6)
    + g.S([top[3], top[2], outer[2], outer[3]], P.awning, 0.6)
    + g.E(outer[3], outer[2], mix(P.awning, DARK.m, 0.35), 0.05)
    + g.S([top[2], top[3], [top[3][0], top[3][1], mid(top[3][2], outer[3][2])], [top[2][0], top[2][1], mid(top[2][2], outer[2][2])]], mix(P.awning, DARK.m, 0.22), 0);
}
const mid = (a, b) => (a + b) / 2;

// A surface texture (kit's sheet op) laid on a quad of world points. u runs along the quad's first edge and v up its
// slope, so the tiles run down the roof. Nothing is drawn when the surface is edge-on or the view is too far out.
export function sheetInk(points, name, u, v) {
  const origin = points[0];
  const right = Dv(...u), down = Dv(...v), p = project(...origin);
  if (Math.abs(right[0] * down[1] - right[1] * down[0]) < 0.04 || unitsPerPx() > 0.68) return '';
  const coords = points.map((q) => [dot(sub(q, origin), u), dot(sub(q, origin), v)]);
  const xs = coords.map(([a]) => a), ys = coords.map(([, b]) => b);
  const bounds = [Math.min(...xs) - 1, Math.min(...ys) - 1, Math.max(...xs) + 1, Math.max(...ys) + 1];
  return `<sheet name="${name}" d="${pd(points)}" matrix="${[...right, ...down, ...p].join(' ')}" bounds="${bounds.join(' ')}"/>`;
}

// The shop name on a shopfront's sign band: a label turned to the face, sized from the band's projected height and
// width. The text is URI-encoded so the markup survives it.
export function signInk(face, shopH, name, W) {
  const at2 = (u, h) => project(...W(at(face, u, h)));
  const h = shopH * 0.78;
  const a = at2(0, h), b = at2(face.len, h);
  const top = at2(face.len / 2, shopH * 0.7), bottom = at2(face.len / 2, shopH * 0.86);
  const size = Math.hypot(top[0] - bottom[0], top[1] - bottom[1]) * 0.9;
  const width = Math.hypot(b[0] - a[0], b[1] - a[1]) * 0.84;
  let angle = Math.atan2(b[1] - a[1], b[0] - a[0]);
  if (angle > Math.PI / 2) angle -= Math.PI;
  if (angle <= -Math.PI / 2) angle += Math.PI;
  const mid2 = at2(face.len / 2, h);
  return `<label text="${encodeURIComponent(name)}" x="${mid2[0]}" y="${mid2[1]}" angle="${angle}" size="${size}" width="${width}" fill="${CERAMIC.l}"/>`;
}

// Roof planes for a rectangle running along x, overhanging the walls by `eaves`.
function gableRoof(g, x0, y0, x1, y1, wallH, roofH, P, texture) {
  const e = 0.06, ridgeY = (y0 + y1) / 2, span = (y1 - y0) / 2;
  const zE = wallH - e * (roofH / span), zR = wallH + roofH;
  const A = [[x0 - e, y0 - e, zE], [x1 + e, y0 - e, zE], [x1 + e, ridgeY, zR], [x0 - e, ridgeY, zR]];
  const B = [[x1 + e, y1 + e, zE], [x0 - e, y1 + e, zE], [x0 - e, ridgeY, zR], [x1 + e, ridgeY, zR]];
  let s = '';
  for (const [q, n] of [[A, [0, -span, roofH * span]], [B, [0, span, roofH * span]]]) {
    if (!g.vis(n)) continue;
    s += g.S(q, g.T(n, P.roofMat), 0.7);
    if (texture) s += g.sheet(q, texture, [q[1][0] - q[0][0], q[1][1] - q[0][1], 0], [q[0][0] - q[3][0], q[0][1] - q[3][1], q[0][2] - q[3][2]]);
  }
  s += g.E([x0 - e, ridgeY, zR + 0.012], [x1 + e, ridgeY, zR + 0.012], mix(P.roof, DARK.m, 0.4), 0.06);
  // the two gable ends
  for (const [x, n] of [[x0, [-1, 0, 0]], [x1, [1, 0, 0]]]) {
    if (!g.vis(n)) continue;
    s += g.S([[x, y0, wallH], [x, y1, wallH], [x, ridgeY, zR - 0.02]], g.T(n, P.wallMat), 0.7);
  }
  return s;
}

// A flat roof over any ring, with a parapet along each side.
function flatRoof(g, ring, wallH, P, texture) {
  let s = g.S(ring.map(([x, y]) => [x, y, wallH]), mix(P.roof, CERAMIC.m, 0.25), 0.7);
  if (texture) { // a rectangle's top: the texture runs along its first edge
    const [a, b, , d] = ring;
    s += g.sheet(ring.map(([x, y]) => [x, y, wallH]), texture, [b[0] - a[0], b[1] - a[1], 0], [d[0] - a[0], d[1] - a[1], 0]);
  }
  const parapet = 0.06;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length];
    s += g.S([[a[0], a[1], wallH], [b[0], b[1], wallH], [b[0], b[1], wallH + parapet], [a[0], a[1], wallH + parapet]], mix(P.wallMat.m, CERAMIC.d, 0.25), 0.45);
    s += g.E([a[0], a[1], wallH + parapet], [b[0], b[1], wallH + parapet], CERAMIC.l, 0.8);
  }
  return s;
}

// The whole building.
//   ring: the ground plan in the building's frame; wallH / roofH: wall and roof heights; P: palette (palette.js);
//   frame: from frameOf; roof: 'gabled' (rectangles only) or 'flat'; use: home, shop, cafe or office;
//   toRoad: the ground direction of the road, or null; seed and cols: the variant.
export function buildingMarkup({ ring, wallH, roofH, P, frame, seed, roof, cols, use, toRoad, roofTex = null, name = null }) {
  const { W, N } = frame;
  const detail = unitsPerPx() * 10 < ringWidth(ring); // the small marks only when a wall is wide enough to show them
  const g = {
    S: (pts, c, w) => shape(pts.map(W), c, w),
    E: (a, b, c, w) => edge(W(a), W(b), c, w),
    T: (n, m) => tone(N(n), m),
    vis: (n) => vis(N(n)),
    // A texture on a quad: the world directions of its edge u and of its slope v, both in the building's frame.
    sheet: (quad, tex, uLocal, vLocal) => sheetInk(quad.map(W), tex, norm(N(uLocal)), norm(N(vLocal)).map((c) => -c)),
    detail,
  };
  const top = ring.map(([x, y]) => [x, y, wallH + roofH]);
  let s = `<g opacity=".55">${castShadow(top.map(W), 0)}</g>`;

  const all = faces(ring);
  const visible = all.filter((face) => g.vis(face.n)).sort((a, b) => dot(N(a.n), [0.6, 0.6, 0.4]) - dot(N(b.n), [0.6, 0.6, 0.4]));
  // A shop or cafe takes the front that faces its road; without a road it takes the longest visible wall.
  const shopWanted = hasShopfront(use);
  const frontOf = (face) => (toRoad ? dot(N(face.n), [toRoad.x, toRoad.z, 0]) : face.len);
  const shopFace = shopWanted && visible.length
    ? visible.reduce((best, face) => (!best || frontOf(face) > frontOf(best) ? face : best), null)
    : null;
  const sign = []; // the shop name is painted on the shop's sign band, after its elevation
  const floors = Math.max(1, Math.min(6, Math.round(wallH / 0.42)));
  for (const face of visible) {
    s += g.S(rect(face, 0, 0, face.len, wallH), g.T(face.n, P.wallMat), 0.9);
    const bays = Math.max(1, Math.min(cols + 1, Math.round(face.len / 0.26)));
    const shop = face === shopFace && face.len > 0.3;
    s += elevation(g, face, P, { wallH, floors, shop, bays });
    if (shop) s += awning(g, face, P, wallH / floors * 0.94 + wallH / floors * 0.06, 0.075);
    if (shop && name) sign.push(signInk(face, wallH / floors * 0.94, name, W));
    // the corner where two walls meet gets its own ink
    s += g.E(at(face, 0, 0), at(face, 0, wallH), mix(P.wallMat.d, INK, 0.35), 0.05);
  }

  const rectangle = ring.length === 4 && roof === 'gabled';
  if (rectangle) {
    const xs = ring.map((p) => p[0]), ys = ring.map((p) => p[1]);
    s += gableRoof(g, Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys), wallH, roofH, P, roofTex);
    if (detail) { // a chimney on one slope, off to the side
      const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
      const cx = x0 + (x1 - x0) * 0.72, cy = y0 + (y1 - y0) * 0.32, ch = wallH + roofH * 0.9;
      s += g.S([[cx, cy, ch], [cx + 0.07, cy, ch], [cx + 0.07, cy + 0.06, ch], [cx, cy + 0.06, ch]], CERAMIC.m, 0.8);
      s += g.S([[cx, cy, ch], [cx + 0.07, cy, ch], [cx + 0.07, cy, ch + 0.09], [cx, cy, ch + 0.09]], CERAMIC.d, 0.8);
    }
  } else {
    s += flatRoof(g, ring, wallH, P, ring.length === 4 ? roofTex : null);
  }
  return s + sign.join('');
}

function ringWidth(ring) {
  const xs = ring.map((p) => p[0]);
  return Math.max(...xs) - Math.min(...xs);
}

// An Object with no type: a plain grey block, so no type is guessed for it.
export function placeholderMarkup({ x0, y0, x1, y1, h }) {
  const grey = METAL;
  return shape([[x0, y0, 0], [x1, y0, 0], [x1, y0, h], [x0, y0, h]], tone([0, -1, 0], grey), 0.9)
    + shape([[x1, y0, 0], [x1, y1, 0], [x1, y1, h], [x1, y0, h]], tone([1, 0, 0], grey), 0.9)
    + shape([[x0, y0, h], [x1, y0, h], [x1, y1, h], [x0, y1, h]], tone([0, 0, 1], grey), 0.9)
    + edge([x0, y0, h * 0.45], [x1, y0, h * 0.45], INK, 0.05)
    + edge([x0 + (x1 - x0) * 0.5, y0, 0], [x0 + (x1 - x0) * 0.5, y0, h], INK, 0.05);
}
