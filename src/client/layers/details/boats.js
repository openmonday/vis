// A small boat moored in the harbour of a real town: a hull with a painted stripe along its sheer, and either an open
// deck with thwarts or a canvas cover. Not a session. Ported, simplified, from the pocket-city kit's boats (city.js:
// BOATS; PolyForm Noncommercial 1.0.0, April Zhu); see NOTICE.md. Sizes are world units (M = 0.16 to the metre).
import { mix, norm, soft, tone } from '../../render/projection.js';
import { groundShadow } from '../../render/projection.js';
import { modelStander } from '../objects/ink/index.js';

const M = 0.16;
const HULLS = ['#f3efe4', '#f3efe4', '#2f5f8a', '#b8483b', '#3f7a5c', '#f3efe4'];
const STRIPES = ['#2f5f8a', '#b8483b', '#3f7a5c', '#e0b04a'];
const COVERS = ['#3f6e9a', '#5c8c6a', '#c9c2b0'];
const INSIDE = '#c8a27a';

const unit = (k, salt) => {
  const v = Math.sin(k * 12.9898 + salt * 78.233) * 43758.5453;
  return v - Math.floor(v);
};

// boat: { x, z, a (degrees), l (length, world units) }; k: its number.
export function boatStander({ x, z, a, l: L }, k) {
  const W = Math.max(1.5 * M, L * 0.31);
  const ca = Math.cos((a * Math.PI) / 180), sa = Math.sin((a * Math.PI) / 180);
  const at = (u, v, h) => [x + u * ca - v * sa, z + u * sa + v * ca, h];
  const N = 7, steps = Array.from({ length: N + 1 }, (_, i) => -1 + (2 * i) / N);
  const half = (t) => Math.max(0, 1 - Math.abs(t) ** 2.4) ** 0.55;
  const side = (sign) => steps.map((t) => ({ t, w: half(t) * sign }));
  const outline = [...side(1), ...side(-1).reverse()].filter((q, i, all) => i === 0 || Math.abs(q.w) > 0.01 || Math.abs(all[i - 1].w) > 0.01);
  const sheer = (t) => (0.95 + 0.3 * t * t) * M;
  const top = outline.map((q) => at((q.t * L) / 2, (q.w * W) / 2, sheer(q.t)));
  const low = outline.map((q) => at(q.t * L * 0.45, q.w * W * 0.38, 0.04 * M));
  const hull = HULLS[k % HULLS.length], stripe = STRIPES[(k * 7 + 3) % STRIPES.length];
  const cover = unit(k, 3) < 0.45 ? COVERS[(k * 5 + 1) % COVERS.length] : null;
  const fp = outline.map((q) => at((q.t * L) / 2, (q.w * W) / 2, 0)).map(([px, pz]) => [px, pz]);
  return modelStander({
    key: `boat:${k}`,
    fp,
    z1: 1.25 * M,
    shadow: groundShadow(fp.map(([px, pz]) => [x + (px - x) * 0.8, z + (pz - z) * 0.8]), 0.5 * M),
    record: (sketch) => {
      sketch.section();
      for (let i = 0; i < top.length; i++) {
        const j = (i + 1) % top.length;
        const a1 = top[i], b1 = top[j], a0 = low[i], b0 = low[j];
        let n = norm([b1[1] - a1[1], -(b1[0] - a1[0]), -0.12]);
        const mx = (a1[0] + b1[0]) / 2 - x, mz = (a1[1] + b1[1]) / 2 - z;
        if (n[0] * mx + n[1] * mz < 0) n = [-n[0], -n[1], n[2]];
        const mid = (p, q, t) => p.map((v, d) => v + (q[d] - v) * t);
        sketch.group({ normal: n, centre: mid(a1, b1, 0.5) });
        sketch.shape([a0, b0, mid(b0, b1, 0.78), mid(a0, a1, 0.78)], tone(n, soft(hull)), 0.45);
        sketch.shape([mid(a0, a1, 0.78), mid(b0, b1, 0.78), b1, a1], tone(n, soft(stripe)), 0.45);
      }
      sketch.section();
      sketch.shape(top, cover ?? hull, 0.5);
      if (!cover) {
        sketch.shape(outline.map((q) => at(q.t * L * 0.4, q.w * W * 0.3, sheer(q.t) - 0.05 * M)), INSIDE, 0.35);
        sketch.shape(outline.map((q) => at(q.t * L * 0.36, q.w * W * 0.22, 0.6 * M)), mix(INSIDE, '#5c4632', 0.25), 0.3);
      }
    },
  });
}
