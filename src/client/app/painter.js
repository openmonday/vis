// The ink painter. It takes the markup the layers produce, compiles it once per camera into canvas paths and
// paints it depth-sorted. Ported from the pocket-city kit (PolyForm Noncommercial 1.0.0, April Zhu); see NOTICE.md.
import { INK, P, PLANT_INK, camV, depthOf, lineOf, norm } from './projection.js';
import { SHEET_PITCH, SHEET_SIZE, drawSheetTile } from './sheets.js';

let ctx = null, canvas = null;
let cacheKey = null;
const cache = new Map();

export function createPainter(element) {
  canvas = element;
  ctx = canvas.getContext('2d');
  return { resize, paint };
}

function resize(width, height, dpr) {
  const w = Math.max(1, Math.round(width * dpr)), h = Math.max(1, Math.round(height * dpr));
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
}

/* ---------- markup -> paint ops ---------- */
// Every stroke width is multiplied by INK_K so a weight of 1 lands at about 0.83 screen pixels.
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
    if (kind === 'sheet') {
      // A surface texture: the outline it fills, the matrix that lays it on the surface, and its extent in that frame.
      ops.push({ kind: 'sheet', path: new Path2D(a.d || ''), name: a.name, matrix: a.matrix.split(' ').map(Number), bounds: a.bounds.split(' ').map(Number) });
      continue;
    }
    if (kind === 'label') {
      // Text on a surface. The text is URI-encoded so that quotes and angle brackets in a keyword survive the markup.
      ops.push({ kind: 'label', text: decodeURIComponent(a.text), x: +a.x, y: +a.y, angle: +a.angle, size: +a.size, width: +a.width, fill: a.fill });
      continue;
    }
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
    if (op.kind === 'sheet') { paintSheet(g, op, opacity); continue; }
    if (op.kind === 'label') { paintLabel(g, op, opacity); continue; }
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

/* ---------- textures and text ---------- */
const tiles = new Map();
function tileOf(name) {
  if (!tiles.has(name)) {
    const canvasElement = document.createElement('canvas');
    canvasElement.width = canvasElement.height = SHEET_SIZE;
    drawSheetTile(canvasElement.getContext('2d'), name);
    tiles.set(name, canvasElement);
  }
  return tiles.get(name);
}

// Lays a repeating tile on a surface: clipped to its outline, in the surface's own frame. The pattern repeats every
// pitch ink units, whatever the tile's pixel size.
function paintSheet(g, op, opacity) {
  const tile = tileOf(op.name), pitch = SHEET_PITCH[op.name] ?? 4.6;
  const [l, t, r, b] = op.bounds;
  g.save();
  g.globalAlpha = opacity;
  g.clip(op.path, op.rule || 'nonzero');
  g.transform(...op.matrix);
  g.scale(pitch / tile.width, pitch / tile.height);
  const scale = tile.width / pitch;
  g.fillStyle = g.createPattern(tile, 'repeat');
  g.fillRect(l * scale, t * scale, (r - l) * scale, (b - t) * scale);
  g.restore();
}

// A short text on a surface, centred on its anchor, turned to the surface's direction. Shrinks to fit its width, and
// is skipped when it would be smaller than four device pixels.
function paintLabel(g, op, opacity) {
  const device = Math.abs(g.getTransform().a) || 1;
  if (op.size * device < 4) return;
  g.save();
  g.translate(op.x, op.y);
  g.rotate(op.angle);
  g.font = `${op.size}px Georgia, "Songti SC", "Noto Serif CJK SC", serif`;
  const measured = g.measureText(op.text).width;
  if (measured > op.width && measured > 0) g.font = `${op.size * op.width / measured}px Georgia, "Songti SC", "Noto Serif CJK SC", serif`;
  g.fillStyle = op.fill;
  g.globalAlpha = opacity;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(op.text, 0, 0);
  g.restore();
}

/* ---------- one paint ---------- */
// stage: { key, viewport, background, flat: [markup], standers: [{ key, at, build }] }
// standers are compiled once per key+viewport and painted back to front. `key` must change whenever the
// camera does: projected markup is only valid for the view it was built in.
export function paint(stage) {
  if (!ctx) return;
  const { viewport, key, background } = stage;
  const width = canvas.width, height = canvas.height;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, width, height);
  if (key !== cacheKey) { cache.clear(); cacheKey = key; }
  ctx.setTransform(viewport.paintScale, 0, 0, viewport.paintScale, 0, 0);
  ctx.lineCap = ctx.lineJoin = 'round';

  paintOps(ctx, compileInk(stage.flat.join(''), viewport.inkK));

  for (const part of orderParts(stage.standers)) {
    const hit = part.live ? null : cache.get(part.key);
    if (hit) { paintOps(ctx, hit); continue; }
    const ops = compileInk(part.build(), viewport.inkK);
    if (!part.live) cache.set(part.key, ops);
    paintOps(ctx, ops);
  }

}


/* ---------- what stands in front of what ---------- */
// Two things standing on the ground whose footprints are disjoint convex polygons: the one nearer the viewer along
// the ground goes later. Only pairs that overlap on screen are compared; the result is a topological sort, and the
// deeper one wins a tie. Ordering by a single depth point puts a person beside a building behind it.
function orderParts(items) {
  if (items.length < 2) return items;
  if (items.some((item) => !item.fp)) return items.slice().sort((a, b) => depthOf(a.at) - depthOf(b.at));
  const V = camV(), g = norm([V[0], V[1], 0]), pp = [-g[1], g[0]], N = items.length;
  const geo = items.map((item) => {
    const pg = item.fp.map((q) => [q[0] * pp[0] + q[1] * pp[1], q[0] * g[0] + q[1] * g[1]]);
    const ps = pg.map((q) => q[0]);
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (const q of item.fp) for (const z of [0, item.z1]) {
      const [X, Y] = P(q[0], q[1], z);
      x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y);
    }
    return { pg, p0: Math.min(...ps), p1: Math.max(...ps), dep: pg.reduce((a, q) => a + q[1], 0) / pg.length, sb: [x0, y0, x1, y1] };
  });
  const gAt = (pg, pm) => {
    let lo = 1e9, hi = -1e9;
    for (let i = 0; i < pg.length; i++) {
      const [p1, g1] = pg[i], [p2, g2] = pg[(i + 1) % pg.length];
      if ((p1 - pm) * (p2 - pm) <= 0 && p1 !== p2) {
        const gg = g1 + (g2 - g1) * (pm - p1) / (p2 - p1);
        lo = Math.min(lo, gg); hi = Math.max(hi, gg);
      }
    }
    return lo > hi ? pg.reduce((a, q) => a + q[1], 0) / pg.length : (lo + hi) / 2;
  };
  const after = Array.from({ length: N }, () => []), indeg = new Array(N).fill(0);
  for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) {
    const A = geo[i], B = geo[j];
    if (A.sb[2] < B.sb[0] || B.sb[2] < A.sb[0] || A.sb[3] < B.sb[1] || B.sb[3] < A.sb[1]) continue;
    const lo = Math.max(A.p0, B.p0), hi = Math.min(A.p1, B.p1);
    if (hi - lo < 1e-4) continue;
    const pm = (lo + hi) / 2, ga = gAt(A.pg, pm), gb = gAt(B.pg, pm);
    if (Math.abs(ga - gb) < 1e-6) continue;
    if (ga < gb) { after[i].push(j); indeg[j]++; } else { after[j].push(i); indeg[i]++; }
  }
  const done = new Array(N).fill(false), out = [];
  for (let n = 0; n < N; n++) {
    let best = -1;
    for (let i = 0; i < N; i++) if (!done[i] && indeg[i] === 0 && (best < 0 || geo[i].dep < geo[best].dep)) best = i;
    if (best < 0) for (let i = 0; i < N; i++) if (!done[i] && (best < 0 || geo[i].dep < geo[best].dep)) best = i; // a cycle: nearest last
    done[best] = true; out.push(items[best]);
    for (const j of after[best]) indeg[j]--;
  }
  return out;
}
