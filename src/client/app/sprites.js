// Sprites: a drawing rendered once to a small canvas and reused while the camera stays near the view it was drawn
// for. A tree looks the same from a few degrees round, so it is drawn for a range of views (yaw in YAW_STEP steps,
// pitch in PITCH_STEP steps, scale in quarter octaves, rounded up so a sprite is only ever drawn smaller) and placed
// at its exact spot each paint. When the camera leaves the range, the old sprite stands in until it is drawn again;
// each paint redraws as many as fit in BUDGET_MS, and reports the rest as pending so the page paints again soon. A
// sprite never drawn before is drawn at once while the paint has spent less than FIRST_BUDGET_MS; past that, a rough
// stand-in takes its place until a later paint.
import { compileInk, paintOps } from './markup.js';
import { withView } from './projection.js';

const YAW_STEP = 15;              // a tree looks the same from 7.5 degrees either way
const PITCH_STEP = 3;
const SCALE_STEPS = 4;           // steps per doubling of the scale
const BUDGET_MS = 12;             // redrawing stale sprites, per paint
const FIRST_BUDGET_MS = 160;      // drawing sprites for the first time, per paint
const MAX_PIXELS = 40e6;          // the device pixels all sprites may hold together
const PAD = 3;                    // device pixels round each sprite, for the ink

const now = () => (globalThis.performance ? performance.now() : Date.now());

function surface(width, height) {
  return typeof OffscreenCanvas === 'function'
    ? new OffscreenCanvas(width, height)
    : Object.assign(document.createElement('canvas'), { width, height });
}

// The range of views a camera falls in.
function rangeOf({ yaw, pitch, ppu, dpr }) {
  const range = {
    yaw: Math.round(yaw / YAW_STEP) * YAW_STEP,
    pitch: Math.round(pitch / PITCH_STEP) * PITCH_STEP,
    ppu: 2 ** (Math.ceil(Math.log2(ppu) * SCALE_STEPS) / SCALE_STEPS),
    dpr,
  };
  range.key = `${range.yaw}|${range.pitch}|${range.ppu}|${dpr}`;
  return range;
}

export function createSprites() {
  const sprites = new Map();
  let pixels = 0;
  let spent = 0;
  let pending = 0;
  let frame = 0;

  // old: the sprite being replaced, whose canvas is drawn over when it is big enough.
  function render(spec, range, old) {
    const scale = range.ppu * range.dpr;
    return withView({ ...range, origin: spec.anchor }, () => {
      const [ax, ay, az, bx, by, bz] = spec.box;
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (let i = 0; i < 8; i++) {
        const [X, Y] = spec.project(i & 1 ? bx : ax, i & 2 ? by : ay, i & 4 ? bz : az);
        x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y);
      }
      const width = Math.max(1, Math.ceil((x1 - x0) * scale) + 2 * PAD);
      const height = Math.max(1, Math.ceil((y1 - y0) * scale) + 2 * PAD);
      const reuse = old && old.canvas.width >= width && old.canvas.height >= height
        && old.canvas.width * old.canvas.height <= width * height * 2;
      const canvas = reuse ? old.canvas : surface(width, height);
      const g = reuse ? old.g : canvas.getContext('2d');
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, canvas.width, canvas.height);
      g.setTransform(scale, 0, 0, scale, -x0 * scale + PAD, -y0 * scale + PAD);
      g.lineCap = g.lineJoin = 'round';
      paintOps(g, compileInk(spec.markup(), 0.83 / range.ppu));
      return {
        range: range.key, canvas, g, pixels: canvas.width * canvas.height, width, height,
        x: x0 - PAD / scale, y: y0 - PAD / scale, w: width / scale, h: height / scale,
      };
    });
  }

  function evict() {
    if (pixels <= MAX_PIXELS) return;
    const old = [...sprites].filter(([, sprite]) => sprite.frame < frame).sort((a, b) => a[1].frame - b[1].frame);
    for (const [key, sprite] of old) {
      if (pixels <= MAX_PIXELS * 0.8) break;
      sprites.delete(key);
      pixels -= sprite.pixels;
    }
  }

  return {
    // Call before each paint.
    begin() {
      frame += 1;
      spent = 0;
      pending = 0;
    },
    // Call after each paint: frees what has not been used for a while. Returns the number of stale sprites drawn.
    end() {
      evict();
      return pending;
    },
    // spec: { key, anchor: [x, y, h], box: [x0, y0, h0, x1, y1, h1], markup: () => kit markup, project, rough }.
    // `project` is the projection's P, used while the sprite is drawn; rough(ctx, at, view) draws a quick stand-in
    // while a sprite that was never drawn waits its turn. at: where the anchor lands on the drawing now.
    draw(ctx, view, spec, at) {
      const range = rangeOf(view);
      let sprite = sprites.get(spec.key);
      if (!sprite && spent >= FIRST_BUDGET_MS && spec.rough) {
        pending += 1;
        spec.rough(ctx, at, view);
        return;
      }
      if (!sprite || (sprite.range !== range.key && spent < BUDGET_MS)) {
        const started = now();
        const fresh = render(spec, range, sprite);
        spent += now() - started;
        if (sprite) pixels -= sprite.pixels;
        sprite = fresh;
        sprites.set(spec.key, sprite);
        pixels += sprite.pixels;
      } else if (sprite.range !== range.key) {
        pending += 1;
      }
      sprite.frame = frame;
      ctx.drawImage(sprite.canvas, 0, 0, sprite.width, sprite.height, at[0] + sprite.x, at[1] + sprite.y, sprite.w, sprite.h);
    },
    clear() {
      sprites.clear();
      pixels = 0;
    },
  };
}
