/* Retained ink. A Sketch records drawing calls once, in world space, and a Model replays them for any camera: each
   paint only projects the stored points and fills and strokes them on the canvas. No markup is built or parsed while
   the camera moves.

   Points are [x, y, h]: the two ground coordinates (the world's x and z) and the height, as in projection.js.

   The calls follow the drawing kit's conventions (projection.js), so a drawing looks the same whichever way it is made:
   - shape(points, fill, w): a filled polygon with an ink edge derived from its fill (0.8 ink wide; none when w is 0);
   - face(points, colour): a filled polygon edged in its own colour, so neighbouring faces close their seams;
   - line(points, w): a thin detail line in the kit's soft ink; edge(a, b, colour, w): a stroked segment.
   Ink widths are in ink units: one lands at about 0.83 screen pixels at any zoom.

   A sketch is cut into sections and groups. A group can carry a normal (it is skipped when it faces away from the
   viewer) and a centre (the groups of one section are drawn far to near). A group or a call can carry a least scale,
   minPpu, in screen pixels per world unit: below it, it is not drawn (small marks vanish when the view is far out).

   Calls of the same style are joined into one canvas path when nothing drawn between them overlaps them, so a wall's
   windows become a handful of fills instead of hundreds. */
import { INK, PLANT_INK, depthOf, lineOf, vis } from './projection.js';

const DETAIL_INK = '#5d5064';
const LOOK_BACK = 48;     // how many earlier calls a call may join past
const PAD = 0.002;        // touching boxes count as overlapping

function boxOfPoints(points) {
  const box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (const p of points) {
    for (let k = 0; k < 3; k++) {
      if (p[k] < box[k]) box[k] = p[k];
      if (p[k] > box[k + 3]) box[k + 3] = p[k];
    }
  }
  return box;
}

const overlaps = (a, b) => a[0] <= b[3] + PAD && b[0] <= a[3] + PAD && a[1] <= b[4] + PAD && b[1] <= a[4] + PAD
  && a[2] <= b[5] + PAD && b[2] <= a[5] + PAD;

function grow(box, other) {
  for (let k = 0; k < 3; k++) {
    box[k] = Math.min(box[k], other[k]);
    box[k + 3] = Math.max(box[k + 3], other[k + 3]);
  }
}

const flat = (points) => {
  const out = new Float64Array(points.length * 3);
  points.forEach((p, i) => { out[i * 3] = p[0]; out[i * 3 + 1] = p[1]; out[i * 3 + 2] = p[2] ?? 0; });
  return out;
};

// The style key of a path call: calls with equal keys may share one canvas path.
const styleKey = (op) => `${op.fill}|${op.stroke}|${op.width}|${op.scale}|${op.pad}|${op.alpha}|${op.strokeAlpha}|${op.closed}|${op.cap}|${op.dash}|${op.minPpu}|${op.rule}|${op.normal}`;

export class Sketch {
  constructor() {
    this.sections = [];
    this.box = null;
    this.minPpu = 0;
    this.normal = null;
    this.section();
  }

  // A new section: its groups are ordered far to near among themselves, after everything before it.
  section() {
    this.current = { groups: [] };
    this.sections.push(this.current);
    this.group();
    return this;
  }

  // A new group in the current section. normal: drawn only when it faces the viewer; centre: its place in the depth
  // order; minPpu: drawn only from this scale up.
  group({ normal = null, centre = null, minPpu = 0 } = {}) {
    this.open = { normal, centre, minPpu, ops: [] };
    this.current.groups.push(this.open);
    return this;
  }

  // The least scale for the calls that follow, until it is set again.
  detail(minPpu = 0) {
    this.minPpu = minPpu;
    return this;
  }

  // The calls that follow are drawn only while `normal` faces the viewer (null: always), until it is set again.
  facing(normal = null) {
    this.normal = normal;
    return this;
  }

  // A path call. rings: lists of points; style: { fill, stroke, width, scale, alpha, strokeAlpha, closed, cap, dash }.
  path(rings, style) {
    const kept = rings.filter((ring) => ring.length >= (style.closed === false ? 2 : 3));
    if (!kept.length) return this;
    const op = {
      kind: 'path', fill: null, stroke: null, width: 0, scale: 'ink', pad: 0, alpha: 1, strokeAlpha: 1, closed: true,
      cap: 'round', dash: null, rule: 'nonzero', minPpu: this.minPpu, normal: this.normal, ...style,
    };
    op.box = boxOfPoints(kept.flat());
    op.rings = kept.map(flat);
    op.key = styleKey(op);
    this.track(op.box);
    const ops = this.open.ops;
    // Join an earlier call of the same style, unless something drawn since overlaps this one.
    for (let i = ops.length - 1, n = 0; i >= 0 && n < LOOK_BACK; i--, n++) {
      const earlier = ops[i];
      if (earlier.key === op.key) {
        earlier.rings.push(...op.rings);
        grow(earlier.box, op.box);
        return this;
      }
      if (overlaps(earlier.box, op.box)) break;
    }
    ops.push(op);
    return this;
  }

  shape(points, fill, w = 0.9) {
    return this.path([points], w ? { fill, stroke: lineOf(fill, false), width: 0.8 } : { fill });
  }

  // A plant's shape: the same, its edge a lighter ink.
  plant(points, fill) {
    return this.path([points], { fill, stroke: lineOf(fill, true), width: 0.8, strokeAlpha: 0.47 });
  }

  fill(points, fill, alpha = 1) {
    return this.path([points], { fill, alpha });
  }

  face(points, colour) {
    return this.path([points], { fill: colour, stroke: colour, width: 0.7 });
  }

  line(points, w = 0.9) {
    return this.path([points], { stroke: DETAIL_INK, width: w, strokeAlpha: 0.65, closed: false });
  }

  edge(a, b, colour, w) {
    const ink = colour === INK || colour === PLANT_INK;
    return this.path([[a, b]], {
      stroke: ink ? DETAIL_INK : colour, width: w, strokeAlpha: ink ? 0.65 : 1, closed: false,
    });
  }

  // An open or closed stroke in its own colour. scale 'ink' keeps the width on screen; 'model' makes it a width in
  // the drawing's units, so it grows with the zoom like the world does, and pad adds that many ink units to it.
  stroke(points, colour, width, { scale = 'ink', pad = 0, closed = false, cap = 'round', alpha = 1, dash = null } = {}) {
    return this.path([points], { stroke: colour, width, scale, pad, closed, cap, strokeAlpha: alpha, dash });
  }

  // A round mark at a point, its radius in the drawing's units: a ball, a head, a shadow seen from above.
  // offset: a shift on the screen, in drawing units.
  disc(centre, rx, ry, { fill = null, stroke = null, width = 0, alpha = 1, offset = null } = {}) {
    const op = { kind: 'disc', centre, rx, ry, fill, stroke, width, alpha, offset, minPpu: this.minPpu, normal: this.normal };
    op.box = boxOfPoints([centre]);
    this.track(op.box);
    this.open.ops.push(op);
    return this;
  }

  // A call that draws itself: draw(ctx, view) with the canvas in drawing units. box: the world points it covers.
  custom(draw, points = []) {
    const op = { kind: 'custom', draw, minPpu: this.minPpu, normal: this.normal };
    if (points.length) {
      op.box = boxOfPoints(points);
      this.track(op.box);
    }
    this.open.ops.push(op);
    return this;
  }

  track(box) {
    if (!this.box) this.box = box.slice();
    else grow(this.box, box);
  }

  // The finished model: the sections with their empty groups dropped, and the world box it covers.
  finish() {
    return {
      sections: this.sections.map(({ groups }) => groups.filter(({ ops }) => ops.length)).filter((groups) => groups.length),
      box: this.box,
    };
  }
}

/* ---------- replay ---------- */

// The camera of one paint (projection.js viewOf): rows maps a world point to the drawing, ppu is screen pixels per world
// unit, unitsPerPx its inverse, inkK the drawing width of one ink unit, paintScale device pixels per drawing unit, and
// size the drawing's width and height.
export function project(rows, x, y, h) {
  return [rows[0] * x + rows[1] * y + rows[2] * h + rows[3], rows[4] * x + rows[5] * y + rows[6] * h + rows[7]];
}

// The screen box of a world box, or null when it lies wholly outside the drawing.
export function screenBox(rows, box, size, margin = 8) {
  if (!box) return null;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i < 8; i++) {
    const x = i & 1 ? box[3] : box[0], y = i & 2 ? box[4] : box[1], h = i & 4 ? box[5] : box[2];
    const X = rows[0] * x + rows[1] * y + rows[2] * h + rows[3];
    const Y = rows[4] * x + rows[5] * y + rows[6] * h + rows[7];
    if (X < x0) x0 = X; if (X > x1) x1 = X; if (Y < y0) y0 = Y; if (Y > y1) y1 = Y;
  }
  if (size && (x1 < -margin || y1 < -margin || x0 > size[0] + margin || y0 > size[1] + margin)) return null;
  return [x0, y0, x1, y1];
}

function tracePath(ctx, rings, closed, rows) {
  ctx.beginPath();
  const [a, b, c, d, e, f, g, h] = rows;
  for (const ring of rings) {
    for (let i = 0; i < ring.length; i += 3) {
      const x = ring[i], y = ring[i + 1], z = ring[i + 2];
      const X = a * x + b * y + c * z + d;
      const Y = e * x + f * y + g * z + h;
      if (i === 0) ctx.moveTo(X, Y);
      else ctx.lineTo(X, Y);
    }
    if (closed) ctx.closePath();
  }
}

// Setting a canvas colour costs a parse even when it does not change, so the last fill, stroke and width written
// while a model paints are remembered and only changes are written. The memory is forgotten whenever something else
// may have drawn: at the start of each model and after each custom call.
const state = { fill: null, stroke: null, width: -1 };
function forget() {
  state.fill = null;
  state.stroke = null;
  state.width = -1;
}
function setFill(ctx, colour) {
  if (state.fill !== colour) {
    ctx.fillStyle = colour;
    state.fill = colour;
  }
}
function setStroke(ctx, colour, width) {
  if (state.stroke !== colour) {
    ctx.strokeStyle = colour;
    state.stroke = colour;
  }
  if (state.width !== width) {
    ctx.lineWidth = width;
    state.width = width;
  }
}

function drawOp(ctx, op, view, alpha) {
  if (op.minPpu && view.ppu < op.minPpu) return;
  if (op.normal && !vis(op.normal)) return;
  if (op.kind === 'custom') {
    op.draw(ctx, view);
    forget();
    return;
  }
  if (op.kind === 'disc') {
    const [X, Y] = project(view.rows, op.centre[0], op.centre[1], op.centre[2] ?? 0);
    ctx.beginPath();
    ctx.ellipse(X + (op.offset?.[0] ?? 0), Y + (op.offset?.[1] ?? 0), op.rx, op.ry, 0, 0, Math.PI * 2);
    if (op.fill) { ctx.globalAlpha = alpha * op.alpha; setFill(ctx, op.fill); ctx.fill(); }
    if (op.stroke && op.width) {
      ctx.globalAlpha = alpha * op.alpha;
      setStroke(ctx, op.stroke, op.width * view.inkK);
      ctx.stroke();
    }
    ctx.globalAlpha = alpha;
    return;
  }
  tracePath(ctx, op.rings, op.closed, view.rows);
  if (op.fill) {
    const a = alpha * op.alpha;
    if (ctx.globalAlpha !== a) ctx.globalAlpha = a;
    setFill(ctx, op.fill);
    ctx.fill(op.rule);
  }
  if (op.stroke && op.width > 0) {
    const a = alpha * op.alpha * op.strokeAlpha;
    if (ctx.globalAlpha !== a) ctx.globalAlpha = a;
    setStroke(ctx, op.stroke, op.scale === 'ink' ? op.width * view.inkK : op.width + op.pad * view.inkK);
    if (op.cap !== 'round') ctx.lineCap = op.cap;
    if (op.dash) ctx.setLineDash(op.dash.map((v) => v * view.inkK));
    ctx.stroke();
    if (op.dash) ctx.setLineDash([]);
    if (op.cap !== 'round') ctx.lineCap = 'round';
  }
  if (ctx.globalAlpha !== alpha) ctx.globalAlpha = alpha;
}

const facing = (group) => !group.normal || vis(group.normal);

// Paints a model for the camera in `view`. The canvas is already scaled to drawing units.
export function drawModel(ctx, model, view) {
  if (!model) return;
  forget();
  const alpha = ctx.globalAlpha;
  for (const groups of model.sections) {
    let shown = groups.filter((group) => facing(group) && !(group.minPpu && view.ppu < group.minPpu));
    if (shown.length > 1 && shown.some((group) => group.centre)) {
      shown = shown.map((group) => ({ group, depth: group.centre ? depthOf(group.centre) : -Infinity }))
        .sort((a, b) => a.depth - b.depth).map(({ group }) => group);
    }
    for (const group of shown) for (const op of group.ops) drawOp(ctx, op, view, alpha);
  }
  ctx.globalAlpha = alpha;
}

// Records with `draw(sketch)` and paints at once: for what moves and is drawn only once at each pose.
export function drawNow(ctx, view, draw) {
  const sketch = new Sketch();
  draw(sketch);
  drawModel(ctx, sketch.finish(), view);
}
