// The tiered conifer: a slotted full cross, printed as layered paper.
import { crossCard } from '../../../paper/paperkit-3d.js';
import { fillLeaf, mix, rng, shade, spanAt, tierTips } from '../../../paper/paperkit-2d.js';
import { treeParams } from '../../../world/size.js';
import { PRINT_PX_PER_UNIT, colorAt } from './shared.js';

// The tiered conifer (shape.pine in examples/countryside.js): a trunk stub and stacked zig-zag tiers.
function pineOutline(height, variant) {
  const { w, h, tiers } = treeParams(height, variant);
  const r = rng(variant.seed);
  const notch = 0.7, trunkW = w * 0.15, trunkH = h * 0.1;
  const tierH = (h - trunkH) / tiers, tip = [];
  for (let i = 0; i < tiers; i++) tip.push([(w / 2) * (1 - (i / tiers) * 0.66) * (0.94 + r() * 0.12), trunkH + i * tierH * 0.9]);
  const right = [], ns = Math.max(2, Math.round((tip[0][0] - trunkW / 2) / (w * 0.16))), dep = tierH * 0.1;
  for (let k = 1; k <= ns; k++) {                       // the scalloped underside of the lowest tier
    const x = trunkW / 2 + (tip[0][0] - trunkW / 2) * k / ns, xm = x - (tip[0][0] - trunkW / 2) / ns / 2;
    right.push([xm, trunkH - dep], [x, trunkH]);
  }
  for (let i = 0; i < tiers; i++) {
    if (i > 0) right.push(tip[i]);
    if (i < tiers - 1) right.push([tip[i + 1][0] * notch, tip[i + 1][1] + tierH * 0.05]);
  }
  const R = [[trunkW / 2, 0], [trunkW / 2, trunkH], ...right, [0, h]];
  const L = R.slice(0, -1).reverse().map(([x, y]) => [-x, y]);
  return [...R, ...L];
}

// Each tier is its own cut layer, laid from the bottom up, so each scalloped lower edge overlaps the tier below with a
// pale lip and a short shadow. Needle strokes sit inside each tier. Based on examples/countryside.js paintPine.
function pinePrint(leaf, variant) {
  return (P) => {
    const { box, pts } = P;
    const rnd = rng(variant.seed + 1);
    const cx = (box.x0 + box.x1) / 2;
    const tones = [leaf, mix(leaf, '#c9c27a', 0.12)], pale = mix(leaf, '#f0eaa8', 0.66), dark = shade(leaf, -0.4);
    P.fill(shade(leaf, -0.18));
    P.felt(0.25);
    const st = spanAt(pts, box.y0 + box.h * 0.02) || [cx - box.w * 0.07, cx + box.w * 0.07];
    let tips = tierTips(pts, box);
    if (tips.length < 2) tips = Array.from({ length: variant.tiers }, (_, i) => [box.w * 0.5 * (1 - i / variant.tiers * 0.7), box.y0 + box.h * (0.1 + 0.8 * i / variant.tiers)]);
    P.layer((g) => g.fillRect(st[0] - box.w * 0.03, box.y0 - 1, st[1] - st[0] + box.w * 0.06, tips[0][1] - box.y0 + box.h * 0.06), '#6b3f26', { lip: 0.6 });
    tips.forEach(([hw, yb], k) => {
      const top = k + 1 < tips.length ? Math.min(box.y1 + 1, tips[k + 1][1] + (box.y1 - tips[k + 1][1]) * 0.6) : box.y1 + 1;
      const n = Math.max(3, Math.round(hw * 2 / (box.w * 0.16))), sw = hw * 2.12 / n, dep = Math.min(sw * 0.32, box.h * 0.035);
      P.layer((g) => {
        g.beginPath(); g.moveTo(cx - hw * 1.06, yb + dep);
        for (let i = 0; i < n; i++) { const x0 = cx - hw * 1.06 + i * sw; g.quadraticCurveTo(x0 + sw / 2, yb - dep, x0 + sw, yb + dep); }
        g.lineTo(cx, top); g.closePath(); g.fill();
      }, tones[k % 2], { rim: 1, lip: 0.7, depth: 1 });
      const nh = (Math.min(top, box.y1) - yb) * 0.55;
      P.draw((g) => {                                       // needle strokes, printed
        for (const [col, m] of [[pale, 10 + Math.round(hw / box.w * 12)], [dark, 6 + Math.round(hw / box.w * 8)]]) {
          g.fillStyle = col;
          for (let i = 0; i < m; i++) {
            const u = (rnd() - 0.5) * 1.5, x = cx + u * hw * 0.8, y = yb + dep * 1.5 + rnd() * nh * 0.7;
            fillLeaf(g, x, y, nh * (0.32 + rnd() * 0.14), -Math.PI / 2 + u * 0.55 + (rnd() - 0.5) * 0.25, 0.16);
          }
        }
      });
    });
    P.innerShade(shade(leaf, -0.6), { alpha: 0.32, blurPx: 10 });
  };
}

export function treeForm(height, style, variant, t, paper) {
  const leaf = colorAt(style, t);
  return crossCard(pineOutline(height, variant), {
    paper, thickness: 0.08, seed: variant.seed,
    paint: pinePrint(leaf, variant),
    print: { pxPerUnit: PRINT_PX_PER_UNIT }, back: 'mirror',
  });
}
