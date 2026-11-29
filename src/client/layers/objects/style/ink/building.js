/* The ink building: a ground plan (rectangle, L or notch) with its walls painted as elevations — storey bands, framed
   windows with a glint and glazing bars, a door, a shopfront with an awning for a shop or a cafe, a stone base — then
   the roof with its tiles, ridge and chimney. The building is drawn in its own frame (x along its length, y across it,
   z up) and turned onto the ground by `turn`, so a building on a street faces the road.
   Roofs: a rectangle takes a gabled or a hipped roof (or stays flat); an L or a notch takes one pitched roof per wing.
   Facades: a cornice, pilasters, shutters and a balcony, each chosen per building from its seed.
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

// A stable number in [0, 1) from a seed and a salt: each choice (roof, facade feature, bay) gets its own draw.
export function unitHash(seed, salt) {
  let h = Math.imul((seed ^ Math.imul(salt + 1, 0x27d4eb2d)) | 0, 0x9e3779b1);
  h ^= h >>> 15;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}

// The roof of an Object's building: 'gabled' or 'hipped' for a rectangle, 'wings' (one pitched roof per wing) for an
// L or a notch, and 'flat' (a parapet) for some of each. Chosen from the seed, so neighbours differ.
export function roofKind(ring, seed) {
  const r = unitHash(seed, 6);
  if (r < 0.25) return 'flat';
  if (ring.length !== 4) return 'wings';
  return r < 0.65 ? 'gabled' : 'hipped';
}

// The facade features of one building. Each is drawn only when the wall is wide enough (the detail flag).
export function facadeFor(seed) {
  return {
    cornice: unitHash(seed, 1) < 0.5,
    pilasters: unitHash(seed, 2) < 0.35,
    shutters: unitHash(seed, 3) < 0.5,
    balcony: unitHash(seed, 4) < 0.3,
  };
}

// The bay edges along a wall of length len: `bays` bays whose widths vary by up to 12% around even, by seed.
export function bayEdges(len, bays, seed) {
  if (bays <= 1) return [0, len];
  const widths = Array.from({ length: bays }, (_, i) => 1 + 0.12 * (unitHash(seed, 10 + i) * 2 - 1));
  const total = widths.reduce((a, b) => a + b, 0);
  const edges = [0];
  let acc = 0;
  for (const w of widths) {
    acc += w;
    edges.push(len * acc / total);
  }
  return edges;
}

// Whether a point of the ring's plane lies inside the ring (even-odd rule).
export function insideRing(ring, [px, py]) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > py) !== (yj > py) && px < (xj - xi) * (py - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

// The rectangles that make up an L or a notch: each vertical slab between two x values, split where the plan's
// interior has gaps, with slabs of the same y-range joined. Returns [{ x0, y0, x1, y1 }], one per wing.
export function wingsOf(ring) {
  const xs = [...new Set(ring.map((p) => p[0]))].sort((a, b) => a - b);
  const wings = [];
  for (let i = 0; i < xs.length - 1; i++) {
    const xm = (xs[i] + xs[i + 1]) / 2;
    const ys = [];
    for (let k = 0; k < ring.length; k++) {
      const a = ring[k], b = ring[(k + 1) % ring.length];
      if (a[1] !== b[1] || Math.min(a[0], b[0]) >= xm || Math.max(a[0], b[0]) <= xm) continue;
      ys.push(a[1]);
    }
    ys.sort((p, q) => p - q);
    for (let k = 0; k + 1 < ys.length; k += 2) {
      const y0 = ys[k], y1 = ys[k + 1];
      const open = wings.find((w) => w.x1 === xs[i] && w.y0 === y0 && w.y1 === y1);
      if (open) open.x1 = xs[i + 1];
      else wings.push({ x0: xs[i], y0, x1: xs[i + 1], y1 });
    }
  }
  return wings;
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
// A point on a face, pushed out along its normal by d.
const out = (face, u, h, d) => {
  const p = at(face, u, h);
  return [p[0] + face.n[0] * d, p[1] + face.n[1] * d, p[2]];
};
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

// A pair of shutters, one either side of a window, on the wall.
function shutters(g, face, u, h, w, hh, P, sw) {
  const gap = 0.012;
  return [u - gap - sw, u + w + gap].map((x0) => g.S(rect(face, x0, h, x0 + sw, h + hh), P.fascia, 0.6)).join('');
}

// A small balcony in front of a window: a deck projecting from the wall, with a rail of posts and a top rail.
function balcony(g, face, P, u, h, w, rail) {
  const d = 0.075, deck = 0.025;
  const u0 = u - 0.03, u1 = u + w + 0.03;
  let s = g.S([out(face, u0, h, 0), out(face, u1, h, 0), out(face, u1, h, d), out(face, u0, h, d)], mix(P.trim, CERAMIC.l, 0.25), 0.7);
  s += g.S([out(face, u0, h - deck, d), out(face, u1, h - deck, d), out(face, u1, h, d), out(face, u0, h, d)], P.trim, 0.7);
  s += g.E(out(face, u0, h + rail, d), out(face, u1, h + rail, d), INK, 0.5);
  for (let k = 0; k <= 3; k++) {
    const t = u0 + (u1 - u0) * k / 3;
    s += g.E(out(face, t, h, d), out(face, t, h + rail, d), INK, 0.35);
  }
  return s;
}

// A band that projects from the wall (a cornice): its front, and a lighter top.
function projectingBand(g, face, h0, h1, d, colour) {
  const front = [out(face, 0, h0, d), out(face, face.len, h0, d), out(face, face.len, h1, d), out(face, 0, h1, d)];
  const top = [at(face, 0, h1), at(face, face.len, h1), out(face, face.len, h1, d), out(face, 0, h1, d)];
  return g.S(front, colour, 0.7) + g.S(top, mix(colour, CERAMIC.l, 0.3), 0.6);
}

// Pilasters: a narrow projecting strip at each end of a wall.
function pilasters(g, face, P, { from, to, width, d }) {
  let s = '';
  for (const u0 of [0, face.len - width]) {
    s += g.S([out(face, u0, from, d), out(face, u0 + width, from, d), out(face, u0 + width, to, d), out(face, u0, to, d)], P.trim, 0.6);
  }
  return s;
}

// The elevation of one wall: base course, storey bands, windows, a door, and a shopfront when the wall carries one.
// The facade features (shutters, a balcony) are drawn only when the detail flag is on.
function elevation(g, face, P, { wallH, floors, shop, bays, detail, facade, seed }) {
  const floorH = wallH / floors;
  let s = '';
  // stone base and a band under the eaves
  s += g.S(rect(face, 0, 0, face.len, Math.min(floorH * 0.34, wallH * 0.16)), P.stone, 0.8);
  s += g.S(rect(face, 0, wallH - floorH * 0.12, face.len, wallH), P.trim, 0.8);
  const shopH = shop ? floorH * 0.94 : 0;
  const edges = bayEdges(face.len, bays, seed);
  for (let j = 0; j < floors; j++) {
    const base = j * floorH;
    if (j > 0) s += g.S(rect(face, 0, base - floorH * 0.05, face.len, base), mix(P.trim, P.wall, 0.4), 0.6);
    if (j === 0 && shop) continue;
    for (let i = 0; i < bays; i++) {
      const b0 = edges[i], bw = edges[i + 1] - b0;
      const winW = Math.min(bw * 0.52, floorH * 0.62), winH = floorH * 0.44;
      const u = b0 + (bw - winW) / 2;
      if (j === 0) {
        const door = i === Math.floor(bays / 2) || bays === 1;
        const dw = Math.min(bw * 0.42, 0.3), dx = u + (winW - dw) / 2;
        s += g.S(rect(face, dx - 0.014, 0, dx + dw + 0.014, floorH * 0.62), P.trim, 0.9);
        s += g.S(rect(face, dx, 0, dx + dw, floorH * 0.58), P.door, 0.8);
        s += g.S(rect(face, dx + dw * 0.58, floorH * 0.24, dx + dw * 0.86, floorH * 0.34), P.glass, 0);
        if (!door) s += window_(g, face, u, floorH * 0.24, winW, winH, P, g.detail);
      } else {
        const wy = base + floorH * 0.28;
        s += window_(g, face, u, wy, winW, winH, P, g.detail);
        const sw = winW * 0.36;
        if (detail && facade.shutters && (bw - winW) / 2 >= sw + 0.03) s += shutters(g, face, u, wy, winW, winH, P, sw);
        if (detail && facade.balcony && j % 2 === 1 && i === Math.floor(bays / 2)) {
          s += balcony(g, face, P, u, base + floorH * 0.2, winW, floorH * 0.16);
        }
      }
    }
  }
  if (shop) {
    // a lit shopfront: fascia band, glazing, mullions, and goods on the shelves behind the glass
    s += g.S(rect(face, 0, 0, face.len, shopH), mix(P.fascia, CERAMIC.l, 0.1), 0.8);
    for (let i = 0; i < bays; i++) {
      const b0 = edges[i], bw = edges[i + 1] - b0;
      const u = b0 + bw * 0.1;
      s += g.S(rect(face, u, shopH * 0.16, u + bw * 0.8, shopH * 0.68), mix(P.glass, CERAMIC.l, 0.35), 0.7);
      s += g.S(rect(face, u + bw * 0.33, shopH * 0.16, u + bw * 0.37, shopH * 0.68), P.trim, 0);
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

// A pitched roof over one box (x0, y0, x1, y1 in the building's frame), overhanging the walls by a little. The ridge runs
// along the box's longer side. hipped: four slopes, with the ends cut back to the ridge; otherwise two slopes and a gable
// at each end. outside(p) says whether a point of the ring's plane lies outside the building, so a gable is drawn only
// where it closes the building's wall and never inside an L or a notch.
function pitchedRoof(g, box, wallH, roofH, P, texture, { hipped = false, outside = () => true }) {
  // Work in a canonical frame where the ridge runs along x; Q maps it to the building's frame and back.
  const across = box.x1 - box.x0 < box.y1 - box.y0;
  const Q = across ? (p) => [p[1], p[0], p[2]] : (p) => p;
  const gq = {
    S: (pts, c, w) => g.S(pts.map(Q), c, w),
    E: (a, b, c, w) => g.E(Q(a), Q(b), c, w),
    T: (n, m) => g.T(Q(n), m),
    vis: (n) => g.vis(Q(n)),
    sheet: (quad, tex, u, v) => g.sheet(quad.map(Q), tex, Q(u), Q(v)),
  };
  const [x0, y0, x1, y1] = across ? [box.y0, box.x0, box.y1, box.x1] : [box.x0, box.y0, box.x1, box.y1];
  const e = 0.06, ridgeY = (y0 + y1) / 2, span = (y1 - y0) / 2;
  const zE = wallH - e * (roofH / span), zR = wallH + roofH;
  const mx = (x0 + x1) / 2;
  const rx0 = hipped ? Math.min(x0 + span, mx) : x0 - e, rx1 = hipped ? Math.max(x1 - span, mx) : x1 + e;
  const A = [[x0 - e, y0 - e, zE], [x1 + e, y0 - e, zE], [rx1, ridgeY, zR], [rx0, ridgeY, zR]];
  const B = [[x1 + e, y1 + e, zE], [x0 - e, y1 + e, zE], [rx0, ridgeY, zR], [rx1, ridgeY, zR]];
  const slopes = [[A, [0, -span, roofH * span]], [B, [0, span, roofH * span]]];
  if (hipped) {
    slopes.push([[[x0 - e, y1 + e, zE], [x0 - e, y0 - e, zE], [rx0, ridgeY, zR]], [-span, 0, roofH * span]]);
    slopes.push([[[x1 + e, y0 - e, zE], [x1 + e, y1 + e, zE], [rx1, ridgeY, zR]], [span, 0, roofH * span]]);
  }
  let s = '';
  for (const [q, n] of slopes) {
    if (!gq.vis(n)) continue;
    s += gq.S(q, gq.T(n, P.roofMat), 0.7);
    if (texture) s += gq.sheet(q, texture, [q[1][0] - q[0][0], q[1][1] - q[0][1], 0], [q[0][0] - q[q.length - 1][0], q[0][1] - q[q.length - 1][1], 0]);
  }
  if (rx1 > rx0) s += gq.E([rx0, ridgeY, zR + 0.012], [rx1, ridgeY, zR + 0.012], mix(P.roof, DARK.m, 0.4), 0.06);
  if (!hipped) {
    // the two gable ends, where the building has a wall to close
    for (const [x, n] of [[x0, [-1, 0, 0]], [x1, [1, 0, 0]]]) {
      const probe = Q([x + (x === x0 ? -0.02 : 0.02), ridgeY, 0]);
      if (!gq.vis(n) || !outside(probe)) continue;
      s += gq.S([[x, y0, wallH], [x, y1, wallH], [x, ridgeY, zR - 0.02]], gq.T(n, P.wallMat), 0.7);
    }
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
//   frame: from frameOf; roof: 'gabled' or 'hipped' (rectangles), 'wings' (an L or a notch: one pitched roof per wing),
//   or 'flat'; use: home, shop, cafe or office; toRoad: the ground direction of the road, or null; seed and cols: the
//   variant.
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
  const facade = facadeFor(seed);
  const sign = []; // the shop name is painted on the shop's sign band, after its elevation
  const floors = Math.max(1, Math.min(6, Math.round(wallH / 0.42)));
  const floorH = wallH / floors;
  for (const face of visible) {
    s += g.S(rect(face, 0, 0, face.len, wallH), g.T(face.n, P.wallMat), 0.9);
    const bays = Math.max(1, Math.min(cols + 1, Math.round(face.len / 0.26)));
    const shop = face === shopFace && face.len > 0.3;
    s += elevation(g, face, P, { wallH, floors, shop, bays, detail, facade, seed });
    if (detail && facade.cornice) s += projectingBand(g, face, wallH - floorH * 0.2, wallH - floorH * 0.08, 0.03, P.trim);
    if (detail && facade.pilasters && face.len > 0.5) {
      s += pilasters(g, face, P, { from: shop ? floorH * 0.94 : 0, to: wallH - floorH * 0.2, width: Math.min(0.06, face.len * 0.06), d: 0.02 });
    }
    if (shop) s += awning(g, face, P, wallH / floors * 0.94 + wallH / floors * 0.06, 0.075);
    if (shop && name) sign.push(signInk(face, wallH / floors * 0.94, name, W));
    // the corner where two walls meet gets its own ink
    s += g.E(at(face, 0, 0), at(face, 0, wallH), mix(P.wallMat.d, INK, 0.35), 0.05);
  }

  const outside = (p) => !insideRing(ring, p);
  const pitched = roof === 'gabled' || roof === 'hipped' || roof === 'wings';
  const wings = pitched && ring.length !== 4 ? wingsOf(ring) : [];
  if (pitched && ring.length === 4) {
    const xs = ring.map((p) => p[0]), ys = ring.map((p) => p[1]);
    const box = { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
    s += pitchedRoof(g, box, wallH, roofH, P, roofTex, { hipped: roof === 'hipped', outside });
    if (detail) { // a chimney on one slope, off to the side
      const { x0, y0, x1, y1 } = box;
      const cx = x0 + (x1 - x0) * 0.72, cy = y0 + (y1 - y0) * 0.32, ch = wallH + roofH * 0.9;
      s += g.S([[cx, cy, ch], [cx + 0.07, cy, ch], [cx + 0.07, cy + 0.06, ch], [cx, cy + 0.06, ch]], CERAMIC.m, 0.8);
      s += g.S([[cx, cy, ch], [cx + 0.07, cy, ch], [cx + 0.07, cy, ch + 0.09], [cx, cy, ch + 0.09]], CERAMIC.d, 0.8);
    }
  } else if (wings.length > 1) {
    // one pitched roof per wing, with the same pitch in each: a narrower wing gets a lower ridge
    const span = (w) => Math.min(w.x1 - w.x0, w.y1 - w.y0) / 2;
    const spanMax = Math.max(...wings.map(span));
    for (const w of wings) s += pitchedRoof(g, w, wallH, roofH * span(w) / spanMax, P, roofTex, { outside });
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
