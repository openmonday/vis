/* The ink walkers: legs and arms as round-capped strokes with a darker outline, a body block, a ball of a head under
   a hair cap, and one soft shadow on the street. Every limb is drawn far side first, so the figure reads at any angle.
   Ported from the pocket-city kit (PolyForm Noncommercial 1.0.0, April Zhu); see NOTICE.md. */
import {
  CAM_K, INK, depthOf, mix, soft,
} from '../../render/projection.js';
import { project } from '../../render/ink.js';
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

function ball(sketch, c, r, m, w = 0.9) {
  const R = r * M * CAM_K;
  sketch.disc(c, R, R, { fill: m.m, stroke: INK, width: w });
  sketch.disc(c, R * 0.7, R * 0.7, { fill: m.l, offset: [R * 0.15, -R * 0.18] });
}

// Limbs of one colour and thickness are stroked together; each is first drawn a little wider in a darker ink, and all
// the dark edges go under all the colours.
function pfig(sketch, limbs) {
  for (const { a, b, r, col } of limbs) {
    sketch.stroke([a, b], mix(col, '#24182a', 0.5), 2 * r * M * CAM_K, { scale: 'model', pad: 0.7 });
  }
  for (const { a, b, r, col } of limbs) sketch.stroke([a, b], col, 2 * r * M * CAM_K, { scale: 'model' });
}

// The top of the head: hair, or a woolly hat (a dome over the ears, a folded cuff and a pompom). Drawn on the screen
// round the projected head.
function headTop(sketch, head, R, hair, hat) {
  sketch.custom((ctx, view) => {
    const [HX, HY] = project(view.rows, ...head);
    ctx.beginPath();
    if (!hat) {
      ctx.moveTo(HX - R, HY + R * 0.15);
      ctx.arc(HX, HY + R * 0.15, R, Math.PI, 0);
      ctx.quadraticCurveTo(HX, HY - R * 0.15, HX - R, HY + R * 0.15);
      ctx.fillStyle = hair;
      ctx.fill();
      return;
    }
    const r = R * 1.07;
    ctx.ellipse(HX, HY + R * 0.02, r, R * 1.14, 0, Math.PI, 0);
    ctx.lineTo(HX + r, HY + R * 0.34);
    ctx.lineTo(HX - r, HY + R * 0.34);
    ctx.closePath();
    ctx.fillStyle = hat;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(HX, HY - R * 1.12, R * 0.32, 0, Math.PI * 2);
    ctx.fillStyle = mix(hat, '#ffffff', 0.3);
    ctx.fill();
  }, [head]);
}

// A walker's arms and body: a shirt with bare arms.
function dressTop(pst, at, h, bob, lk, arms) {
  pst(at(0, arms[0][1], 1.3 * h + bob), arms[0][0], 0.06, lk.skin.l);
  pst(at(0, 0, 0.86 * h + bob), at(0, 0, 1.3 * h + bob), 0.25, lk.shirt);
  pst(at(0, arms[1][1], 1.3 * h + bob), arms[1][0], 0.06, lk.skin.l);
}

const sq = (x, y, r) => [[x - r, y - r], [x + r, y - r], [x + r, y + r], [x - r, y + r]];

// The footprint and height of a walker, which the painter orders it by.
export function walkerFootprint({ p, look }) {
  return { fp: sq(p[0], p[1], 0.35 * M), z1: 1.9 * look.tall * M };
}

// pedestrian(sketch, { p:[x, z], d:[dx, dz], walked, look }): one walker, swinging its arms and legs with the distance
// walked, recorded into a sketch for the current camera.
export function pedestrian(sketch, { p, d, walked = 0, look }) {
  const limbs = [];
  const pst = (a, b, r, col) => limbs.push({ a, b, r, col });
  const [x, y] = p, s = walked, h = look.tall, n = [-d[1], d[0]];
  const ph = s * 2.4, sw = Math.sin(ph) * 0.26, bob = Math.abs(Math.cos(ph)) * 0.04;
  const at = (fwd, side, z) => [x + (d[0] * fwd + n[0] * side) * M, y + (d[1] * fwd + n[1] * side) * M, z * M];
  sketch.disc([x, y, 0], 0.34 * M * CAM_K, 0.17 * M * CAM_K, { fill: '#65576e', alpha: 0.23 });
  // legs and arms: draw the far side first
  const legs = [[sw, 0.1], [-sw, -0.1]].sort((a, b) => depthOf(at(0, a[1], 0)) - depthOf(at(0, b[1], 0)));
  for (const [fw, sd] of legs) pst(at(0, sd, 0.78 * h + bob), at(fw, sd, 0.05), 0.1, look.pants);
  const armL = at(-sw * 0.8, 0.26, 0.98 * h + bob), armR = at(sw * 0.8, -0.26, 0.98 * h + bob);
  const arms = [[armL, 0.26], [armR, -0.26]].sort((a, b) => depthOf(a[0]) - depthOf(b[0]));
  dressTop(pst, at, h, bob, look, arms);
  pfig(sketch, limbs);
  ball(sketch, at(0, 0, 1.6 * h + bob), 0.21, look.skin, 0.5);
  headTop(sketch, at(0, 0, 1.62 * h + bob), 0.215 * M * CAM_K, look.hair, look.hat);
}
