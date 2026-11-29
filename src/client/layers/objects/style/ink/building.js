/* The ink building: a box with a gabled or flat roof, each visible wall painted as an elevation — storey bands,
   framed windows with a glint and glazing bars, a door, a shopfront with an awning, a stone base — then the roof
   with its tiles, ridge and chimney. Drawn in projected space, so a window is a quad on its own wall.
   The elevation vocabulary follows the pocket-city kit (PolyForm Noncommercial 1.0.0, April Zhu); see NOTICE.md. */
import {
  CERAMIC, DARK, INK, METAL, castShadow, dot, edge, mix, shape, tone, unitsPerPx, vis,
} from '../../../../app/projection.js';

// Two unit vectors and a normal per wall: along the wall (u) and up (v).
function faces(x0, y0, x1, y1) {
  return [
    { a: [x0, y0], b: [x1, y0], n: [0, -1, 0], len: x1 - x0 },
    { a: [x1, y0], b: [x1, y1], n: [1, 0, 0], len: y1 - y0 },
    { a: [x1, y1], b: [x0, y1], n: [0, 1, 0], len: x1 - x0 },
    { a: [x0, y1], b: [x0, y0], n: [-1, 0, 0], len: y1 - y0 },
  ];
}

const at = (face, u, h) => [
  face.a[0] + (face.b[0] - face.a[0]) / face.len * u,
  face.a[1] + (face.b[1] - face.a[1]) / face.len * u,
  h,
];
const rect = (face, u0, h0, u1, h1) => [at(face, u0, h0), at(face, u1, h0), at(face, u1, h1), at(face, u0, h1)];

// One framed window. The bars are skipped when the pane is too small to show them.
function window_(face, u, h, w, hh, P, bars) {
  const trim = 0.012;
  let s = shape(rect(face, u - trim, h - trim, u + w + trim, h + hh + trim), P.frame, 0.9);
  s += shape(rect(face, u, h, u + w, h + hh), P.glass, 0.7);
  // a glint: a pale facet across the upper-left of the pane
  s += shape([at(face, u, h), at(face, u + w * 0.42, h), at(face, u + w * 0.14, h + hh), at(face, u, h + hh)], mix(P.glass, CERAMIC.l, 0.55), 0);
  if (bars) {
    s += shape(rect(face, u + w * 0.5 - 0.007, h, u + w * 0.5 + 0.007, h + hh), P.trim, 0.35);
    s += shape(rect(face, u, h + hh * 0.62, u + w, h + hh * 0.62 + 0.007), P.trim, 0.35);
  }
  return s;
}

// The elevation of one wall: base course, storey bands, windows, a door, and a shopfront on the chosen wall.
function elevation(face, P, { wallH, floors, shop, bays, seed, detail }) {
  const floorH = wallH / floors;
  let s = '';
  // stone base and a band under the eaves
  s += shape(rect(face, 0, 0, face.len, Math.min(floorH * 0.34, wallH * 0.16)), P.stone, 0.8);
  s += shape(rect(face, 0, wallH - floorH * 0.12, face.len, wallH), P.trim, 0.8);
  const shopH = shop ? floorH * 0.94 : 0;
  const bay = face.len / bays;
  const winW = Math.min(bay * 0.52, floorH * 0.62), winH = floorH * 0.44;
  for (let j = 0; j < floors; j++) {
    const base = j * floorH;
    if (j > 0 && j < floors) s += shape(rect(face, 0, base - floorH * 0.05, face.len, base), mix(P.trim, P.wall, 0.4), 0.6);
    if (j === 0 && shop) continue;
    for (let i = 0; i < bays; i++) {
      const u = i * bay + (bay - winW) / 2;
      if (j === 0) {
        const door = i === Math.floor(bays / 2) || bays === 1;
        const dw = Math.min(bay * 0.42, 0.3), dx = u + (winW - dw) / 2;
        s += shape(rect(face, dx - 0.014, 0, dx + dw + 0.014, floorH * 0.62), P.trim, 0.9);
        s += shape(rect(face, dx, 0, dx + dw, floorH * 0.58), P.door, 0.8);
        s += shape(rect(face, dx + dw * 0.58, floorH * 0.24, dx + dw * 0.86, floorH * 0.34), P.glass, 0);
        if (!door) s += window_(face, u, floorH * 0.24, winW, winH, P, detail);
      } else s += window_(face, u, base + floorH * 0.28, winW, winH, P, detail);
    }
  }
  if (shop) {
    // a lit shopfront: fascia band, glazing, mullions, and goods on the shelves behind the glass
    s += shape(rect(face, 0, 0, face.len, shopH), mix(P.fascia, CERAMIC.l, 0.1), 0.8);
    for (let i = 0; i < bays; i++) {
      const u = i * bay + bay * 0.1;
      s += shape(rect(face, u, shopH * 0.16, u + bay * 0.8, shopH * 0.68), mix(P.glass, CERAMIC.l, 0.35), 0.7);
      s += shape(rect(face, u + bay * 0.33, shopH * 0.16, u + bay * 0.37, shopH * 0.68), P.trim, 0);
    }
    s += shape(rect(face, 0, shopH * 0.7, face.len, shopH * 0.86), P.ink, 0.7);
  }
  return s;
}

// A shopfront's awning: a slab over the wall, its top lighter than its underside.
function awning(face, P, height, depth) {
  const u0 = 0.04, u1 = face.len - 0.04;
  const top = [at(face, u0, height), at(face, u1, height), at(face, u1, height - depth * 0.5), at(face, u0, height - depth * 0.5)];
  const outer = top.map(([x, y, h]) => [x + face.n[0] * depth, y + face.n[1] * depth, h]);
  return shape(top, mix(P.awning, CERAMIC.l, 0.08), 0.6)
    + shape([top[3], top[2], outer[2], outer[3]], P.awning, 0.6)
    + edge(outer[3], outer[2], mix(P.awning, DARK.m, 0.35), 0.05)
    + shape([top[2], top[3], [top[3][0], top[3][1], mid(top[3][2], outer[3][2])], [top[2][0], top[2][1], mid(top[2][2], outer[2][2])]], mix(P.awning, DARK.m, 0.22), 0);
}
const mid = (a, b) => (a + b) / 2;

// Roof planes for a gable running along x, overhanging the walls by `eaves`.
function gableRoof(x0, y0, x1, y1, wallH, roofH, P, detail) {
  const e = 0.06, ridgeY = (y0 + y1) / 2, span = (y1 - y0) / 2;
  const zE = wallH - e * (roofH / span), zR = wallH + roofH;
  const A = [[x0 - e, y0 - e, zE], [x1 + e, y0 - e, zE], [x1 + e, ridgeY, zR], [x0 - e, ridgeY, zR]];
  const B = [[x1 + e, y1 + e, zE], [x0 - e, y1 + e, zE], [x0 - e, ridgeY, zR], [x1 + e, ridgeY, zR]];
  let s = '';
  for (const [q, n] of [[A, [0, -span, roofH * span]], [B, [0, span, roofH * span]]]) {
    if (!vis(n)) continue;
    s += shape(q, tone(n, P.roofMat), 0.7);
    if (detail) { // tile courses, parallel to the ridge
      for (let k = 1; k < 6; k++) {
        const t = k / 6;
        const p0 = [q[0][0] + (q[3][0] - q[0][0]) * t, q[0][1] + (q[3][1] - q[0][1]) * t, zE + (zR - zE) * t];
        const p1 = [q[1][0] + (q[2][0] - q[1][0]) * t, q[1][1] + (q[2][1] - q[1][1]) * t, zE + (zR - zE) * t];
        s += edge(p0, p1, mix(P.roof, DARK.m, 0.45), 0.04);
      }
    }
  }
  s += edge([x0 - e, ridgeY, zR + 0.012], [x1 + e, ridgeY, zR + 0.012], mix(P.roof, DARK.m, 0.4), 0.06);
  // the two gable ends
  for (const [x, n] of [[x0, [-1, 0, 0]], [x1, [1, 0, 0]]]) {
    if (!vis(n)) continue;
    s += shape([[x, y0, wallH], [x, y1, wallH], [x, ridgeY, zR - 0.02]], tone(n, P.wallMat), 0.7);
  }
  return s;
}

function flatRoof(x0, y0, x1, y1, wallH, P) {
  let s = shape([[x0, y0, wallH], [x1, y0, wallH], [x1, y1, wallH], [x0, y1, wallH]], mix(P.roof, CERAMIC.m, 0.25), 0.7);
  const parapet = 0.06;
  const ring = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  for (let i = 0; i < 4; i++) {
    const a = ring[i], b = ring[(i + 1) % 4];
    s += shape([[a[0], a[1], wallH], [b[0], b[1], wallH], [b[0], b[1], wallH + parapet], [a[0], a[1], wallH + parapet]], mix(P.wallMat.m, CERAMIC.d, 0.25), 0.45);
    s += edge([a[0], a[1], wallH + parapet], [b[0], b[1], wallH + parapet], CERAMIC.l, 0.8);
  }
  return s;
}

// The whole building. variant: { seed, cols, roof }; palette: from palette.js; h: its height in world units.
export function buildingMarkup({ x, z, x0, y0, x1, y1, wallH, roofH, P, seed, roof, cols }) {
  const detail = x1 - x0 > unitsPerPx() * 26; // add the small marks only when the wall is wide enough to show them
  let s = `<g opacity=".55">${castShadow([[x0, y0, wallH + roofH], [x1, y0, wallH + roofH], [x1, y1, wallH + roofH], [x0, y1, wallH + roofH]], 0)}</g>`;

  const walls = faces(x0, y0, x1, y1);
  const visible = walls.filter((face) => vis(face.n)).sort((a, b) => dot(a.n, [0.6, 0.6, 0.4]) - dot(b.n, [0.6, 0.6, 0.4]));
  // the shopfront goes on the longest visible wall facing the viewer, so it is never hidden
  const shopFace = visible.reduce((best, face) => (!best || face.len > best.len ? face : null), null);
  const floors = Math.max(1, Math.min(3, Math.round(wallH / 0.46)));
  for (const face of visible) {
    s += shape(rect(face, 0, 0, face.len, wallH), tone(face.n, P.wallMat), 0.9);
    const bays = Math.max(1, Math.min(cols + 1, Math.round(face.len / 0.26)));
    const shop = face === shopFace && seed % 2 === 0 && face.len > 0.3;
    s += elevation(face, P, { wallH, floors, shop, bays, seed, detail });
    if (shop) s += awning(face, P, wallH / floors * 0.94 + wallH / floors * 0.06, 0.075);
    // the corner where two walls meet gets its own ink
    s += edge(at(face, 0, 0), at(face, 0, wallH), mix(P.wallMat.d, INK, 0.35), 0.05);
  }
  s += roof === 'flat' ? flatRoof(x0, y0, x1, y1, wallH, P) : gableRoof(x0, y0, x1, y1, wallH, roofH, P, detail);

  if (detail && roof !== 'flat') { // a chimney on one slope, off to the side
    const cx = x0 + (x1 - x0) * 0.72, cy = y0 + (y1 - y0) * 0.32, ch = wallH + roofH * 0.9;
    s += shape([[cx, cy, ch], [cx + 0.07, cy, ch], [cx + 0.07, cy + 0.06, ch], [cx, cy + 0.06, ch]], CERAMIC.m, 0.8);
    s += shape([[cx, cy, ch], [cx + 0.07, cy, ch], [cx + 0.07, cy, ch + 0.09], [cx, cy, ch + 0.09]], CERAMIC.d, 0.8);
  }
  return s;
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

