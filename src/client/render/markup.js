// The kit's ink markup, compiled to canvas paths and painted. The markup is the small SVG-like vocabulary the drawing
// kit's primitives return (projection.js); retained models (ink.js) replace it wherever a drawing is painted often, and
// it stays for what is drawn once into a sprite (sprites.js). Ported from the pocket-city kit (PolyForm Noncommercial
// 1.0.0, April Zhu); see NOTICE.md.
import { INK, PLANT_INK, lineOf } from './projection.js';

// Every stroke width is multiplied by inkK so a weight of 1 lands at about 0.83 screen pixels.
export function compileInk(markup, inkK) {
  const ops = [], clips = new Map();
  let clip = null;
  for (const tag of markup.matchAll(/<(\/?[A-Za-z]+)\b([^>]*)>/g)) {
    const kind = tag[1], a = {};
    if (kind === '/clipPath') { clip = null; continue; }
    if (kind === '/g') { ops.push({ kind: 'pop' }); continue; }
    for (const attr of tag[2].matchAll(/([\w-]+)="([^"]*)"/g)) a[attr[1]] = attr[2];
    if (kind === 'clipPath') { clip = new Path2D(); clips.set(a.id, clip); continue; }
    if (kind === 'g') { ops.push({ kind: 'push', clip: clips.get((a['clip-path'] || '').slice(5, -1)), alpha: Number(a.opacity || 1) }); continue; }
    let path;
    if (kind === 'path') path = new Path2D(a.d || '');
    else if (kind === 'ellipse' || kind === 'circle') {
      path = new Path2D();
      path.ellipse(+a.cx, +a.cy, Number(a.r || a.rx), Number(a.r || a.ry), 0, 0, Math.PI * 2);
    } else continue;
    if (clip) { clip.addPath(path); continue; }
    const fill = a.fill === 'none' ? null : a.fill || null, raw = a.stroke;
    const marker = raw === INK || raw === '#231e16' || raw === '#231e17';
    const detail = marker && !fill;
    const stroke = marker ? (fill ? lineOf(fill, raw === PLANT_INK) : '#5d5064') : raw;
    const style = a.style && a.style.match(/stroke-width:([\d.]+)/);
    const width = (style ? +style[1] : (marker && fill ? 0.8 : +(a['stroke-width'] || 1))) * inkK;
    ops.push({
      kind: 'shape', path, fill, stroke, width, alpha: Number(a.opacity || 1),
      strokeAlpha: Number(a['stroke-opacity'] || 1) * (raw === PLANT_INK ? 0.47 : detail ? 0.65 : 1),
      rule: a['fill-rule'] || 'nonzero',
    });
  }
  return ops;
}

export function paintOps(g, ops) {
  let opacity = g.globalAlpha;
  for (const op of ops) {
    if (op.kind === 'push') {
      g.save();
      if (op.clip) g.clip(op.clip);
      g.globalAlpha *= op.alpha;
      opacity = g.globalAlpha;
      continue;
    }
    if (op.kind === 'pop') { g.restore(); opacity = g.globalAlpha; continue; }
    if (op.fill) { g.globalAlpha = opacity * op.alpha; g.fillStyle = op.fill; g.fill(op.path, op.rule); }
    if (op.stroke && op.width > 0) {
      g.globalAlpha = opacity * op.alpha * op.strokeAlpha;
      g.strokeStyle = op.stroke;
      g.lineWidth = op.width;
      g.stroke(op.path);
    }
    g.globalAlpha = opacity;
  }
}
