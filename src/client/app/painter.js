// The painter: puts one frame of the world on the canvas.
//
// A scene is { flat, standers, movers }: the flat print (a retained model, app/ink.js: the plate, the ground, the
// shadows), the static things that stand on it (Objects), and the live ones that move (people, cars). Everything
// static is painted once per camera into a still frame: the print, then the standers that are in view, back to front.
// While the camera stays put, each frame copies the still frame and paints only the movers; where a static stander
// stands in front of a mover, it is painted again over it, clipped to the mover's box. So the animation costs the
// movers, not the world.
import { drawModel, screenBox } from './ink.js';
import { P, camV, viewOf } from './projection.js';
import { groundFrame, nearer, orderParts, placeOf } from './order.js';
import { createSprites } from './sprites.js';

const CELL = 48; // drawing units per cell of the screen index of standers

function surface(width, height) {
  return typeof OffscreenCanvas === 'function'
    ? new OffscreenCanvas(width, height)
    : Object.assign(document.createElement('canvas'), { width, height });
}

// A coarse grid over the screen, so a mover only meets the standers near it.
function screenIndex(entries) {
  const cells = new Map();
  entries.forEach((entry, index) => {
    const [x0, y0, x1, y1] = entry.geo.sb;
    for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++) {
      for (let j = Math.floor(y0 / CELL); j <= Math.floor(y1 / CELL); j++) {
        const key = `${i},${j}`;
        if (!cells.has(key)) cells.set(key, []);
        cells.get(key).push(index);
      }
    }
  });
  return ([x0, y0, x1, y1]) => {
    const found = new Set();
    for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++) {
      for (let j = Math.floor(y0 / CELL); j <= Math.floor(y1 / CELL); j++) {
        for (const index of cells.get(`${i},${j}`) ?? []) found.add(index);
      }
    }
    return [...found].sort((a, b) => a - b);
  };
}

export function createPainter(canvas) {
  const ctx = canvas.getContext('2d');
  const sprites = createSprites();
  const env = { sprites };
  let still = null;        // { key, canvas, entries, near, frame, stale, rasters }
  let scene = null;
  let lastKey = null;

  function resize(width, height, dpr) {
    const w = Math.max(1, Math.round(width * dpr)), h = Math.max(1, Math.round(height * dpr));
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
  }

  function begin(g, viewport, background) {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1;
    g.fillStyle = background;
    g.fillRect(0, 0, canvas.width, canvas.height);
    g.setTransform(viewport.paintScale, 0, 0, viewport.paintScale, 0, 0);
    g.lineCap = g.lineJoin = 'round';
  }

  const inView = (view) => ({ at }) => {
    const [X, Y] = P(at[0], at[1], 0);
    return X > -4 && Y > -4 && X < view.size[0] + 4 && Y < view.size[1] + 4;
  };

  // While the camera moves: the print, then the standers and the movers together, in one order, straight to the
  // canvas. Returns true when some sprites are stale.
  function paintMoving(viewport, background) {
    begin(ctx, viewport, background);
    const view = viewOf();
    sprites.begin();
    drawModel(ctx, scene.flat, view);
    const standers = scene.standers.filter((stander) => screenBox(view.rows, stander.box, view.size));
    const movers = scene.movers.map((mover) => ({ mover, place: mover.place() })).filter(({ place }) => inView(view)(place))
      .map(({ mover, place }) => ({ ...place, paint: mover.paint }));
    for (const item of orderParts([...standers, ...movers], camV(), P)) item.paint(ctx, view, env);
    return sprites.end() > 0;
  }

  // The still frame: the print and every static stander in view, in order.
  function paintStill(key, viewport, background) {
    const width = canvas.width, height = canvas.height;
    if (!still || still.canvas.width !== width || still.canvas.height !== height) {
      still = { canvas: surface(width, height) };
    }
    const g = still.canvas.getContext('2d');
    begin(g, viewport, background);
    const view = viewOf();
    sprites.begin();
    drawModel(g, scene.flat, view);
    const shown = scene.standers.filter((stander) => screenBox(view.rows, stander.box, view.size));
    const ordered = orderParts(shown, camV(), P);
    const frame = groundFrame(camV());
    const entries = ordered.map((stander) => ({ stander, geo: placeOf(stander, frame, P) }));
    for (const { stander } of entries) stander.paint(g, view, env);
    const pending = sprites.end();
    Object.assign(still, { key, entries, near: screenIndex(entries), frame, stale: pending > 0, rasters: new Map() });
  }

  // A static stander as a raster of the still frame's camera: painted once, then copied wherever it stands in front
  // of a mover.
  function rasterOf(entry, view) {
    let raster = still.rasters.get(entry);
    if (raster) return raster;
    const box = screenBox(view.rows, entry.stander.box) ?? entry.geo.sb;
    const scale = view.paintScale;
    const x = Math.floor(box[0] * scale) - 2, y = Math.floor(box[1] * scale) - 2;
    const width = Math.max(1, Math.ceil(box[2] * scale) + 2 - x), height = Math.max(1, Math.ceil(box[3] * scale) + 2 - y);
    const canvas = surface(width, height);
    const g = canvas.getContext('2d');
    g.setTransform(scale, 0, 0, scale, -x, -y);
    g.lineCap = g.lineJoin = 'round';
    entry.stander.paint(g, view, env);
    raster = { canvas, x: x / scale, y: y / scale, w: width / scale, h: height / scale };
    still.rasters.set(entry, raster);
    return raster;
  }

  // One mover, and the standers in front of it copied again over it.
  function paintMover(mover, place, view) {
    const geo = placeOf(place, still.frame, P);
    mover.paint(ctx, view, env);
    const near = still.near(geo.sb);
    let first = Infinity;
    for (const index of near) if (nearer(geo, still.entries[index].geo) > 0) first = Math.min(first, index);
    if (first === Infinity) return;
    const [x0, y0, x1, y1] = geo.sb;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x0 - 1, y0 - 1, x1 - x0 + 2, y1 - y0 + 2);
    ctx.clip();
    for (const index of near) {
      if (index < first) continue;
      const raster = rasterOf(still.entries[index], view);
      ctx.drawImage(raster.canvas, raster.x, raster.y, raster.w, raster.h);
    }
    ctx.restore();
  }

  // stage: { key, viewport, background, scene }. key must change whenever the camera or the scene does. Returns true
  // when the page should paint again soon: some sprites are stale, or the camera has just stopped.
  function paint({ key, viewport, background, scene: next }) {
    if (next !== scene) {
      scene = next;
      still = null;
      sprites.clear();
      lastKey = null;
    }
    if (!scene) return false;
    const moved = key !== lastKey;
    lastKey = key;
    // A moving camera with movers in the world: one ordered pass, and a still frame once the camera stops.
    if (moved && scene.movers.length) {
      still = null;
      paintMoving(viewport, background);
      return true;
    }
    if (!still || still.key !== key || still.stale) paintStill(key, viewport, background);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.drawImage(still.canvas, 0, 0);
    if (scene.movers.length) {
      ctx.setTransform(viewport.paintScale, 0, 0, viewport.paintScale, 0, 0);
      ctx.lineCap = ctx.lineJoin = 'round';
      const view = viewOf();
      const shown = scene.movers.map((mover) => ({ mover, place: mover.place() })).filter(({ place }) => inView(view)(place));
      const V = camV();
      const depth = ({ place: { at } }) => at[0] * V[0] + at[1] * V[1];
      shown.sort((a, b) => depth(a) - depth(b));
      for (const { mover, place } of shown) paintMover(mover, place, view);
    }
    return still.stale;
  }

  return { resize, paint };
}
