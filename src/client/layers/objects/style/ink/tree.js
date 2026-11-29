/* The ink tree: a branching skeleton of round-capped strokes, and a crown of leaf sprays. Each spray is a small lobed
   plane that faces the viewer, placed on a volume around the crown's centre, and painted back to front, as in the
   pocket-city kit's crowns (foliage.js). A spruce keeps the kit's drooping needle cards instead.
   Ported from the pocket-city kit (PolyForm Noncommercial 1.0.0, April Zhu); see NOTICE.md. */
import {
  CAM_K, INK, P, SUN, camRows, camV, depthOf, dot, f, litRow, mix, offView, pd, pdR, unitsPerPx, visRow,
} from '../../../../app/projection.js';
import { FULL_CROWN, FULL_SPRAYS } from '../../crowns.js';

// 1 linden · 2 elm vase · 3 chestnut · 4 dense · 5 airy · 6 chunky · 7 column · 18 spruce (cards)
const FORM = {
  1: { fork: 0.3, w: 0.34, limbs: 5, leader: true, twigs: 4 },
  2: { fork: 0.28, w: 0.38, limbs: 5, vase: 0.5, twigs: 4 },
  3: { fork: 0.3, w: 0.42, limbs: 6, twigs: 4 },
  4: { fork: 0.3, w: 0.34, limbs: 5, twigs: 5 },
  5: { fork: 0.35, w: 0.24, limbs: 6, leader: true, twigs: 4, wood: 0.7 },
  6: { fork: 0.3, w: 0.36, limbs: 5, twigs: 3 },
  7: { fork: 0.2, w: 0.14, limbs: 6, leader: true, twigs: 4 },
  18: { conifer: true },
};
export const TREE_STYLES = Object.keys(FORM).map(Number);
const GOLDEN = 2.39996323;

const norm3 = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

// The leaf sprays of a crown: `count` of them (the crown budget decides it), each scaled by `scale` so that a crown with
// fewer sprays covers about the same area. Each spray: its centre c, its facing n, its radii r (across) and ry (up), a
// tilt, two ranks (j colours it, k keeps it while the crown thins), its lobed outline in unit coordinates and its accents.
function makeSprays(style, fm, { x, z, H, R, count = FULL_SPRAYS, scale = 1 }) {
  const width = H * fm.w, vase = fm.vase || 0;
  const lobes = style === 3 ? 7 : style === 4 ? 11 : 9;
  const sprays = [];
  for (let i = 0; i < count; i++) {
    const v = (i + 0.5) / count * 2 - 1;
    const a = i * GOLDEN + R() * 6.28 + (R() - 0.5) * 0.33;
    const n = norm3([Math.cos(a) * Math.sqrt(1 - v * v), Math.sin(a) * Math.sqrt(1 - v * v), v]);
    const girth = width * (0.8 + 0.11 * R()) * (1 + vase * (v - 0.1));
    const c = [x + n[0] * girth + width * 0.07 * v, z + n[1] * girth, H * (0.672 + 0.248 * v)];
    const r = width * 0.295 * (0.88 + 0.21 * R()) * scale, ry = H * 0.087 * (0.92 + 0.14 * R()) * scale;
    const outline = [];
    for (let k = 0; k < lobes * 2; k++) {
      const t = k * Math.PI / lobes, b = k % 2 ? 0.74 + 0.14 * R() : 0.98 + 0.13 * R();
      outline.push([Math.cos(t) * b, Math.sin(t) * b]);
    }
    const accents = [];
    for (let j = 0; j < 4; j++) {
      accents.push({ x: (R() - 0.5) * 1.2, y: (R() - 0.5) * 1.05, dx: (j % 2 ? 1 : -1) * 0.22 });
    }
    sprays.push({ c, n, r, ry, tilt: (R() - 0.5) * 0.57, j: R(), k: R(), outline, accents });
  }
  return sprays;
}

// makeTree(style, { x, z, H, seed, m, m2, share2, crowns }): m is the leaf colour {l, m, d}, m2 a second colour mixed in at
// share2, x/z the ground point, and crowns {count, scale} the crown budget's share (crowns.js; the full crown by default).
// Built once per Object and reused by every paint.
export function makeTree(style, { x, z, H = 2, seed = 1, m, m2, share2 = 0.35, crowns = FULL_CROWN }) {
  let sd = Math.floor(seed * 7919) % 2147483646 + 1;
  const R = () => { sd = (sd * 16807) % 2147483647; return (sd - 1) / 2147483646; };
  const lerp3 = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
  const add3 = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
  const segs = [], twigs = [], leaves = [], base = [x, z, 0];
  const fm = FORM[style] || FORM[1];
  if (fm.conifer) { // a straight trunk and twelve tiers of drooping needle cards, narrowing to the tip
    const k0 = H / 11;
    segs.push([base, [x, z, H * 0.8], 0.16 * k0]);
    for (let k = 0; k < 12; k++) {
      const zz = (1.6 + k * 0.78) * k0, r = (3.1 * (1 - k / 12) + 0.3) * k0, n = Math.max(6, Math.round(r / k0 * 5));
      for (let i = 0; i < n; i++) {
        const a = i / n * Math.PI * 2 + k * 0.4 + R() * 0.2;
        const out = [Math.cos(a), Math.sin(a), 0], c = [x + out[0] * r * 0.55, z + out[1] * r * 0.55, zz - 0.25 * k0];
        const nn = norm3([out[0] * 0.5, out[1] * 0.5, 1]), t = norm3([out[0], out[1], -0.45]), sd2 = cross3(nn, t);
        const L2 = r * 0.55, W = 0.45 * k0;
        leaves.push({ c, n: nn, m, pts: [add3(c, t, -L2), add3(c, sd2, W), add3(c, t, L2), add3(c, sd2, -W)] });
      }
    }
    leaves.forEach((lf, i) => { lf.k = (i * 0.618034) % 1; lf.j = (i * 0.754878 + 0.5) % 1; });
    return { kind: 'card', x, z, segs, twigs: [], leaves, zc: H * 0.45, zTop: H, ext: 3.4 * k0 };
  }

  const wood = fm.wood || 1, vase = fm.vase || 0;
  const zf = H * fm.fork, zc = (zf + H) / 2 + H * 0.04, rz = (H - zf) / 2, C = [x, z, zc];
  // the crown's outer shell at height u (-1 bottom .. 1 top) and direction a
  const shell = (u, a) => {
    const k = Math.sqrt(Math.max(0, 1 - u * u)) * (1 + vase * (u - 0.2));
    return [x + Math.cos(a) * H * fm.w * k, z + Math.sin(a) * H * fm.w * k, zc + u * rz];
  };
  segs.push([base, [x, z, zf], (0.1 + H * 0.008) * wood]);
  const tips = [], n = fm.limbs + (fm.leader ? 1 : 0);
  for (let k = 0; k < n; k++) {
    const lead = fm.leader && k === n - 1, a = k / fm.limbs * Math.PI * 2 + R() * 0.9;
    const u = lead ? 0.85 : (vase ? 0.25 + R() * 0.45 : -0.05 + R() * 0.5);
    const end = lead ? [x, z, zc + rz * 0.85] : lerp3(C, shell(u, a), 0.78), mid = lerp3([x, z, zf], end, 0.5);
    mid[2] += H * 0.03;
    const r0 = (0.045 + H * 0.0045) * wood;
    segs.push([[x, z, zf], mid, r0], [mid, end, r0 * 0.65]);
    for (let j = 0; j < fm.twigs; j++) {
      const tip = lerp3(C, shell(Math.max(-0.7, Math.min(0.9, u + (R() - 0.5) * 0.7)), a + (R() - 0.5) * 1.1), 0.92);
      twigs.push([lerp3(mid, end, 0.4 + R() * 0.6), tip, r0 * 0.35]);
      tips.push(tip);
    }
  }
  const sprays = makeSprays(style, fm, { x, z, H, R, count: crowns.count, scale: crowns.scale });
  // Rescale the skeleton so the highest point is H, as before; the sprays are placed from H directly.
  const vertices = new Set([...segs, ...twigs].flatMap(([a, b]) => [a, b]));
  const peak = Math.max(...[...vertices].map((p) => p[2]));
  const heightScale = H / (peak || 1);
  for (const p of vertices) p[2] *= heightScale;
  return {
    kind: 'spray', x, z, segs, twigs, leaves: [], sprays, zc: zc * heightScale, zTop: H,
    // the crown's reach: the sprays' outer edge, which grows with their scale (1.3 for the full crown)
    ext: H * fm.w * (1 + vase * 0.8) * (0.95 + 0.35 * crowns.scale),
  };
}

/* ---------- drawing ---------- */
const PATH_F = (p) => `${f(p[0])} ${f(p[1])}`;

// A closed outline through the midpoints of its points, each point a control point: the kit's smooth lobed shape.
function lobedD(points) {
  const n = points.length, mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  let d = `M${PATH_F(mid(points[n - 1], points[0]))}`;
  for (let k = 0; k < n; k++) d += `Q${PATH_F(points[k])} ${PATH_F(mid(points[k], points[(k + 1) % n]))}`;
  return `${d}Z`;
}

// The screen-space transform of one spray: a unit point (u, v) goes to centre + rotate(tilt) (u rx, v ry).
function sprayTransform(XY, tilt, rx, ry) {
  const cs = Math.cos(tilt), sn = Math.sin(tilt);
  return ([u, v]) => {
    const px = u * rx, py = v * ry;
    return [XY[0] + px * cs - py * sn, XY[1] + px * sn + py * cs];
  };
}

// The leaf colour of one spray, lit by the sun (the kit's four bands).
function shadeOf(spray, pal) {
  const light = dot(spray.n, SUN) + 0.19 * (spray.j - 0.5);
  if (light > 0.4) return mix(pal.l, '#fff1c4', 0.12);
  if (light > -0.05) return pal.l;
  if (light > -0.43) return mix(pal.m, '#86768b', 0.13);
  return mix(pal.d, '#776c80', 0.18);
}

// drawSprays: the crown from the current camera, back to front. keep: the share of the crown still on (below half, the
// bare twigs show instead); the kit thins sprays by their k rank and shrinks each one a little.
function drawSprays(T, { bark, keep, m, m2, share, palette }) {
  const size = 0.74 + 0.26 * keep, pick = (s) => (m2 && s.j < share ? m2 : m || palette.leaf);
  const kept = T.sprays.filter((s) => s.k < 0.56 + 0.44 * keep).sort((a, b) => depthOf(a.c) - depthOf(b.c));
  let out = '';
  for (const s of kept) {
    const XY = P(...s.c), rx = s.r * size * CAM_K, ry = s.ry * size * CAM_K;
    const to = sprayTransform(XY, s.tilt, rx, ry);
    const shade = shadeOf(s, pick(s));
    const outline = lobedD(s.outline.map(to));
    if (rx / unitsPerPx() > 4.5) out += `<path d="${outline}" fill="${shade}" stroke="${mix(shade, '#585156', 0.32)}" stroke-width=".3"/>`;
    else out += `<path d="${outline}" fill="${shade}"/>`;
    if (rx / unitsPerPx() > 5) {
      const light = dot(s.n, SUN) + 0.19 * (s.j - 0.5);
      const accent = mix(shade, light < 0 ? '#726365' : '#fff4c7', 0.24);
      let d = '';
      for (const a of s.accents) {
        const p0 = to([a.x, a.y]), c1 = to([a.x + a.dx * 0.18, a.y - 0.19]), p1 = to([a.x + a.dx, a.y - 0.18]);
        const c2 = to([a.x + a.dx * 0.87, a.y - 0.01]);
        d += `M${PATH_F(p0)}Q${PATH_F(c1)} ${PATH_F(p1)}Q${PATH_F(c2)} ${PATH_F(p0)}Z`;
      }
      out += `<path d="${d}" fill="${accent}"/>`;
    }
  }
  // the wood under a crown that is still thin; a full crown hides it
  return bareWood(T, { bark, keep }) + out;
}

// The branches as round-capped strokes with a slightly darker edge; pieces of one thickness share a path.
function bareWood(T, { bark, keep }) {
  const segs = keep < 0.5 ? T.segs.concat(T.twigs) : T.segs, rMax = Math.max(...segs.map((s) => s[2]));
  const grp = new Map();
  for (const [a, b, r] of segs) {
    const k = r >= rMax * 0.99 ? 0 : r > rMax * 0.3 ? 1 : 2;
    const g = grp.get(k) || { d: '', rs: 0, n: 0 };
    g.d += pd([a, b], false); g.rs += r; g.n++; grp.set(k, g);
  }
  const byR = new Map();
  for (const g of grp.values()) byR.set(g.rs / g.n, g.d);
  let br = '';
  const edgeC = mix(bark, INK, 0.45);
  for (const r of [...byR.keys()].sort((p, q) => q - p)) {
    const d = byR.get(r), W = 2 * r * CAM_K;
    br += `<path d="${d}" fill="none" stroke="${edgeC}" style="stroke-width:${(W + 0.5).toFixed(2)}" stroke-linecap="round"/>`
      + `<path d="${d}" fill="none" stroke="${bark}" style="stroke-width:${W.toFixed(2)}" stroke-linecap="round"/>`;
  }
  return br;
}

// drawCards: a spruce's needle cards, as before, merged by colour and side of the trunk. Every card winds the same way
// (the spruce's tiers are built that way), so merging them cannot cancel any overlap.
function drawCards(T, { bark, keep, m = null, m2 = null, share = 0, palette }) {
  const rw = camRows(), vw = visRow(), lw = litRow(), V = camV(), groups = [new Map(), new Map()];
  for (const lf of T.leaves) {
    if (lf.k >= keep) continue;
    const n = lf.n, d0 = n[0] * lw[0] + n[1] * lw[1] + n[2] * lw[2];
    const d = n[0] * vw[0] + n[1] * vw[1] + n[2] * vw[2] > 1e-6 ? d0 : -d0;
    const tk = d > -0.15 ? 'l' : d > -0.45 ? 'm' : 'd';
    const g = groups[(lf.c[0] - T.x) * V[0] + (lf.c[1] - T.z) * V[1] > 0 ? 1 : 0];
    const lm = m2 && lf.j < share ? m2 : m || lf.m;
    let e = g.get(lm);
    if (!e) g.set(lm, e = { d: '', m: '', l: '' });
    e[tk] += pdR(rw, lf.pts);
  }
  let leaves = '';
  for (const g of groups) {
    for (const [lm, e] of g) for (const k of ['d', 'm', 'l']) if (e[k]) leaves += `<path d="${e[k]}" fill="${lm[k]}" stroke="${INK}" stroke-width=".3" stroke-linejoin="round"/>`;
  }
  return bareWood(T, { bark, keep }) + leaves;
}

// drawTree(T, { bark, palette, keep, m, m2, share }): the markup for one tree from the current camera.
// keep is the share of the crown still on; below half a crown the bare twigs show.
export function drawTree(T, { bark, keep = 1, m = null, m2 = null, share = 0, palette }) {
  if (offView([[T.x - T.ext, T.z - T.ext], [T.x + T.ext, T.z - T.ext], [T.x + T.ext, T.z + T.ext], [T.x - T.ext, T.z + T.ext]], 0, T.zTop)) return '';
  const args = { bark, keep, m, m2, share, palette };
  return T.kind === 'spray' ? drawSprays(T, args) : drawCards(T, args);
}
