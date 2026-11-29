/* The ink walkers: legs and arms as round-capped strokes with a darker outline, a body block, a ball of a head under
   a hair cap, and one soft shadow on the street. Every limb is drawn far side first, so the figure reads at any angle.
   Ported from the pocket-city kit (PolyForm Noncommercial 1.0.0, April Zhu); see NOTICE.md. */
import {
  CAM_K, INK, P, depthOf, f, mix, pd, soft,
} from '../../app/projection.js';
import { M } from './vehicles.js';

const SKINS = ['#f0c5a1', '#dcaa82', '#c48d65', '#a87154', '#f6d2b4'].map(soft);
const CLOTHES = ['#d68070', '#538e91', '#e2ad59', '#7994b4', '#b991a3', '#efe3cd', '#5f9e7f'];
const PANTS = ['#515c70', '#3f4a6e', '#5a5560', '#7a6a58', '#2f3a52'];
const HAIR = ['#2b211c', '#3d2c1f', '#1f1b22', '#5a3a26', '#8a6a4a'];
const rnd = (s) => {
  const v = Math.sin(s * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
};
const pick = (list, r) => list[Math.floor(r * list.length) % list.length];

// One walker's clothes and build, fixed by its own number so it looks the same on every paint.
export function dressed(k) {
  return {
    skin: pick(SKINS, rnd(k * 5.1)),
    shirt: pick(CLOTHES, rnd(k * 6.3)),
    pants: pick(PANTS, rnd(k * 7.9)),
    hair: pick(HAIR, rnd(k * 8.7)),
    tall: 0.96 + 0.1 * rnd(k + 2),
  };
}

function ball(c, r, m, w = 0.9) {
  const [X, Y] = P(...c), R = r * M * CAM_K;
  return `<circle cx="${f(X)}" cy="${f(Y)}" r="${f(R)}" fill="${m.m}" stroke="${INK}" stroke-width="${w}"/>`
    + `<circle cx="${f(X + R * 0.15)}" cy="${f(Y - R * 0.18)}" r="${f(R * 0.7)}" fill="${m.l}"/>`;
}

// Limbs of one colour and thickness share a path; each is first drawn a little wider in a darker ink.
function pfig(limbs) {
  const outl = new Map(), runs = [];
  for (const { a, b, r, col } of limbs) {
    const d = pd([a, b], false), k = r + col;
    const o = outl.get(k);
    if (o) o.d += d; else outl.set(k, { r, col, d });
    const last = runs[runs.length - 1];
    if (last && last.k === k) last.d += d; else runs.push({ k, r, col, d });
  }
  let s = '';
  for (const { r, col, d } of outl.values()) {
    s += `<path d="${d}" fill="none" stroke="${mix(col, '#24182a', 0.5)}" style="stroke-width:${(2 * r * M * CAM_K + 0.7).toFixed(2)}" stroke-linecap="round"/>`;
  }
  for (const { r, col, d } of runs) {
    s += `<path d="${d}" fill="none" stroke="${col}" style="stroke-width:${(2 * r * M * CAM_K).toFixed(2)}" stroke-linecap="round"/>`;
  }
  return s;
}

const pstick = (a, b, r, col) => {
  const d = pd([a, b], false), W = 2 * r * M * CAM_K;
  return `<path d="${d}" fill="none" stroke="${mix(col, '#24182a', 0.5)}" style="stroke-width:${(W + 0.7).toFixed(2)}" stroke-linecap="round"/>`
    + `<path d="${d}" fill="none" stroke="${col}" style="stroke-width:${W.toFixed(2)}" stroke-linecap="round"/>`;
};

// The top of the head: hair, or a woolly hat (a dome over the ears, a folded cuff and a pompom).
function headTop(HX, HY, R, hair, hat) {
  if (!hat) {
    return `<path d="M${f(HX - R)} ${f(HY + R * 0.15)}a${f(R)} ${f(R)} 0 0 1 ${f(2 * R)} 0Q${f(HX)} ${f(HY - R * 0.15)} ${f(HX - R)} ${f(HY + R * 0.15)}Z" fill="${hair}"/>`;
  }
  const r = R * 1.07, ink = 'stroke="#24182a" stroke-width=".4" stroke-linejoin="round"';
  return `<path d="M${f(HX - r)} ${f(HY + R * 0.34)}L${f(HX - r)} ${f(HY + R * 0.02)}A${f(r)} ${f(R * 1.14)} 0 0 1 ${f(HX + r)} ${f(HY + R * 0.02)}L${f(HX + r)} ${f(HY + R * 0.34)}Z" fill="${hat}" ${ink}/>`
    + `<path d="M${f(HX - r)} ${f(HY + R * 0.34)}L${f(HX - r)} ${f(HY + R * 0.02)}Q${f(HX)} ${f(HY - R * 0.16)} ${f(HX + r)} ${f(HY + R * 0.02)}L${f(HX + r)} ${f(HY + R * 0.34)}Q${f(HX)} ${f(HY + R * 0.16)} ${f(HX - r)} ${f(HY + R * 0.34)}Z" fill="${mix(hat, '#ffffff', 0.16)}" ${ink}/>`
    + `<circle cx="${f(HX)}" cy="${f(HY - R * 1.12)}" r="${f(R * 0.32)}" fill="${mix(hat, '#ffffff', 0.3)}" ${ink}/>`;
}

// A walker's arms and body: a shirt with bare arms.
function dressTop(pst, at, h, bob, lk, arms) {
  pst(at(0, arms[0][1], 1.3 * h + bob), arms[0][0], 0.06, lk.skin.l);
  pst(at(0, 0, 0.86 * h + bob), at(0, 0, 1.3 * h + bob), 0.25, lk.shirt);
  pst(at(0, arms[1][1], 1.3 * h + bob), arms[1][0], 0.06, lk.skin.l);
}

const sq = (x, y, r) => [[x - r, y - r], [x + r, y - r], [x + r, y + r], [x - r, y + r]];

// pedestrian({ p:[x, z], d:[dx, dz], walked, look }): one walker, swinging its arms and legs with the distance walked.
export function pedestrian({ p, d, walked = 0, look }) {
  const limbs = [];
  const pst = (a, b, r, col) => limbs.push({ a, b, r, col });
  const [x, y] = p, s = walked, h = look.tall, n = [-d[1], d[0]];
  const ph = s * 2.4, sw = Math.sin(ph) * 0.26, bob = Math.abs(Math.cos(ph)) * 0.04;
  const at = (fwd, side, z) => [x + (d[0] * fwd + n[0] * side) * M, y + (d[1] * fwd + n[1] * side) * M, z * M];
  let svg = `<ellipse cx="${f(P(x, y, 0)[0])}" cy="${f(P(x, y, 0)[1])}" rx="${f(0.34 * M * CAM_K)}" ry="${f(0.17 * M * CAM_K)}" fill="#65576e" opacity=".23"/>`;
  // legs and arms: draw the far side first
  const legs = [[sw, 0.1], [-sw, -0.1]].sort((a, b) => depthOf(at(0, a[1], 0)) - depthOf(at(0, b[1], 0)));
  for (const [fw, sd] of legs) pst(at(0, sd, 0.78 * h + bob), at(fw, sd, 0.05), 0.1, look.pants);
  const armL = at(-sw * 0.8, 0.26, 0.98 * h + bob), armR = at(sw * 0.8, -0.26, 0.98 * h + bob);
  const arms = [[armL, 0.26], [armR, -0.26]].sort((a, b) => depthOf(a[0]) - depthOf(b[0]));
  dressTop(pst, at, h, bob, look, arms);
  svg += pfig(limbs);
  svg += ball(at(0, 0, 1.6 * h + bob), 0.21, look.skin, 0.5);
  const [HX, HY] = P(...at(0, 0, 1.62 * h + bob)), R = 0.215 * M * CAM_K;
  svg += headTop(HX, HY, R, look.hair, look.hat);
  return { fp: sq(x, y, 0.35 * M), z1: 1.9 * h * M, svg };
}
