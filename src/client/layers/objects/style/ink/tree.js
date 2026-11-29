/* The ink tree: a branching skeleton of round-capped strokes and a few hundred small leaf cards, built once in
   world coordinates. A paint only projects it: the wood, then the back leaves, then the front ones, with the leaves
   of one colour and one tone merged into one shape, so a tree is about a dozen elements.
   Ported from the pocket-city kit (PolyForm Noncommercial 1.0.0, April Zhu); see NOTICE.md. */
import {
  CAM_K, INK, P, camRows, camV, f, litRow, mix, offView, pd, pdR, visRow,
} from '../../../../app/projection.js';

// 1 linden · 2 elm vase · 3 chestnut · 4 dense · 5 airy · 6 chunky · 7 column · 18 spruce
const FORM = {
  1: { fork: 0.3, w: 0.34, limbs: 5, leader: true, twigs: 4, count: 230, size: 0.058, spread: 0.22 },
  2: { fork: 0.28, w: 0.38, limbs: 5, vase: 0.5, twigs: 4, count: 230, size: 0.058, spread: 0.22 },
  3: { fork: 0.3, w: 0.42, limbs: 6, twigs: 4, count: 250, size: 0.06, spread: 0.22 },
  4: { fork: 0.3, w: 0.34, limbs: 5, twigs: 5, count: 420, size: 0.038, spread: 0.2 },
  5: { fork: 0.35, w: 0.24, limbs: 6, leader: true, twigs: 4, count: 120, size: 0.04, spread: 0.3, wood: 0.7 },
  6: { fork: 0.3, w: 0.36, limbs: 5, twigs: 3, count: 90, size: 0.1, spread: 0.2 },
  7: { fork: 0.2, w: 0.14, limbs: 6, leader: true, twigs: 4, count: 220, size: 0.045, spread: 0.14 },
  18: { conifer: true },
};
export const TREE_STYLES = Object.keys(FORM).map(Number);
const LOD = 0.62; // the share of the full leaf count kept; each leaf grows so the crown covers the same area

// makeTree(style, { x, z, H, seed, m, m2, share2 }): m is the leaf colour {l, m, d}, m2 a second colour mixed in
// at share2, and x/z the ground point. Built once per Object and reused by every paint.
export function makeTree(style, { x, z, H = 2, seed = 1, m, m2, share2 = 0.35 }) {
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
    return { x, z, segs, twigs: [], leaves, zc: H * 0.45, zTop: H, ext: 3.4 * k0 };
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
  // leaves: small kite-shaped cards around the twig tips, each turned its own way (mostly facing up and out)
  const count = Math.max(Math.round(fm.count * LOD), Math.min(fm.count, 68)), grow = Math.sqrt(fm.count / count);
  for (let i = 0; i < count; i++) {
    const t = tips[i % tips.length];
    const q = [t[0] + (R() - 0.5) * H * fm.spread, t[1] + (R() - 0.5) * H * fm.spread, t[2] + (R() - 0.5) * H * fm.spread * 0.75];
    const out = norm3([q[0] - x, q[1] - z, 0]);
    const nn = norm3([out[0] * 0.55 + (R() - 0.5) * 0.9, out[1] * 0.55 + (R() - 0.5) * 0.9, 0.75 + R() * 0.4]);
    const rot = R() * 6.3, t1 = norm3(cross3(nn, [Math.cos(rot), Math.sin(rot), 0.3])), t2 = cross3(nn, t1);
    const s = 1.18 * H * fm.size * grow * (0.75 + R() * 0.5);
    const at = (a, b) => add3(add3(q, t1, a), t2, b);
    leaves.push({
      c: q, n: nn, m: m2 && R() < share2 ? m2 : m, k: (i * 0.618034) % 1, j: (i * 0.754878 + 0.5) % 1,
      pts: [at(s, 0), at(s * 0.42, s * 0.52), at(-s * 0.22, s * 0.6), at(-s * 0.85, 0), at(-s * 0.25, -s * 0.55), at(s * 0.32, -s * 0.48)],
    });
  }
  const vertices = new Set([...segs, ...twigs].flatMap(([a, b]) => [a, b]));
  for (const leaf of leaves) { vertices.add(leaf.c); for (const p of leaf.pts) vertices.add(p); }
  const peak = Math.max(...[...vertices].map((p) => p[2]));
  const heightScale = H / (peak || 1);
  for (const p of vertices) p[2] *= heightScale;
  return { x, z, segs, twigs, leaves, zc: zc * heightScale, zTop: H, ext: H * fm.w * (1 + vase * 0.8) + H * fm.spread * 0.5 };
}

const norm3 = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

// drawTree(T, { bark, palette, keep, m, m2, share }): the markup for one tree from the current camera.
// keep is the share of leaves still on; below half a crown the bare twigs show again.
export function drawTree(T, { bark, keep = 1, m = null, m2 = null, share = 0, palette }) {
  if (offView([[T.x - T.ext, T.z - T.ext], [T.x + T.ext, T.z - T.ext], [T.x + T.ext, T.z + T.ext], [T.x - T.ext, T.z + T.ext]], 0, T.zTop)) return '';
  // per leaf only two dot products (facing and light) and its side of the trunk, against rows worked out once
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
  const leafSVG = (g) => {
    let s = '';
    for (const [lm, e] of g) for (const k of ['d', 'm', 'l']) if (e[k]) s += `<path d="${e[k]}" fill="${lm[k]}" stroke="${INK}" stroke-width=".3" stroke-linejoin="round"/>`;
    return s;
  };
  // wood as round-capped strokes with a slightly darker edge; pieces of one thickness share a path, thickest first
  const byR = new Map();
  const segs = keep < 0.5 ? T.segs.concat(T.twigs) : T.segs, rMax = Math.max(...segs.map((s) => s[2]));
  const grp = new Map();
  for (const [a, b, r] of segs) {
    const k = r >= rMax * 0.99 ? 0 : r > rMax * 0.3 ? 1 : 2;
    const g = grp.get(k) || { d: '', rs: 0, n: 0 };
    g.d += pd([a, b], false); g.rs += r; g.n++; grp.set(k, g);
  }
  for (const g of grp.values()) byR.set(g.rs / g.n, g.d);
  let br = '';
  const edgeC = mix(bark, INK, 0.45);
  for (const r of [...byR.keys()].sort((p, q) => q - p)) {
    const d = byR.get(r), W = 2 * r * CAM_K;
    br += `<path d="${d}" fill="none" stroke="${edgeC}" style="stroke-width:${(W + 0.5).toFixed(2)}" stroke-linecap="round"/>`
      + `<path d="${d}" fill="none" stroke="${bark}" style="stroke-width:${W.toFixed(2)}" stroke-linecap="round"/>`;
  }
  // a soft pigmented backing behind the whole crown, so gaps between leaves read as one mass, not as holes
  let backing = '';
  if (keep >= 0.5) {
    const centre = P(T.x, T.z, T.zc), bins = new Array(20).fill(null);
    for (const leaf of T.leaves) if (leaf.k < keep) for (const pt of leaf.pts) {
      const q = P(...pt), dx = q[0] - centre[0], dy = q[1] - centre[1], r = dx * dx + dy * dy;
      const i = Math.min(19, Math.floor((Math.atan2(dy, dx) + Math.PI) / (2 * Math.PI) * 20));
      if (!bins[i] || bins[i].r < r) bins[i] = { q, r };
    }
    const rim = bins.filter(Boolean).map((b) => b.q), pigment = m || palette.leaf;
    if (rim.length > 3) {
      const path = rim.map(([x, y], i) => {
        const p = rim[(i + rim.length - 1) % rim.length];
        return (i ? 'L' : 'M') + f((p[0] + x) * 0.46 + centre[0] * 0.08) + ' ' + f((p[1] + y) * 0.46 + centre[1] * 0.08) + 'L' + f(x) + ' ' + f(y);
      }).join('') + 'Z';
      backing = `<path d="${path}" fill="${pigment.m}" stroke="${INK}" stroke-width=".5"/>`;
    }
  }
  return br + backing + leafSVG(groups[0]) + leafSVG(groups[1]); // wood first: the crown covers its limbs
}
