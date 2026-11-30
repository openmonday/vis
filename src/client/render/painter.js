// The painter: puts one frame of the world on the canvas.
//
// A scene is { flat, standers, movers }: the flat print (a retained model, render/ink.js: the plate, the ground, the
// shadows), the static things that stand on it (Objects), and the live ones that move (people, cars). Everything
// static is painted once per camera into a still frame: the print, then the standers that are in view, back to front.
// While the camera stays put, each frame copies the still frame and paints only the movers; where a static stander
// stands in front of a mover, it is painted again over it, clipped to the mover's box. So the animation costs the
// movers, not the world.
//
// The still frame also answers which Object is under a point (pick), from the rasters of its standers, and outlines
// the Objects the page points out (highlight) over the copied frame, with whatever stood in front of them painted
// again over the outline. Neither changes the still frame, so hovering costs one copy and one outline.
import { drawModel, screenBox } from './ink.js';
import { alphaMask, boxesMeet, maskHit, pickFront } from '../ui/pick.js';
import { P, camV, viewOf } from './projection.js';
import { groundFrame, nearer, orderParts, placeOf } from './order.js';
import { createSprites } from './sprites.js';
import { paintPaper } from './paper.js';

const CELL = 48; // drawing units per cell of the screen index of standers
const HIT_RADIUS = 2; // css pixels of grace round a stander's ink when picking

// The outlines of a highlighted Object, outermost ring first, in css pixels: a paper halo that parts it from what is
// behind, and an ink line round it. The selected one is drawn bolder than the hovered one. Where something stands in
// front of it, its ink line still shows faintly through (xray, an alpha), so a hidden Object can be found.
const HALOS = {
  hover: { rings: [{ r: 3.5, colour: 'rgba(255,252,244,.95)' }, { r: 1.6, colour: 'rgba(44,42,37,.55)' }], xray: 0.45 },
  selected: { rings: [{ r: 4.5, colour: 'rgba(255,252,244,1)' }, { r: 2.2, colour: 'rgba(44,42,37,.95)' }], xray: 0.7 },
};
const HALO_STEPS = 16;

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
  let pixelRatio = 1;
  const ctx = canvas.getContext('2d');
  const sprites = createSprites();
  const env = { sprites };
  let still = null;        // { key, canvas, entries, near, frame, stale, rasters, view, items, halos }
  let version = 0;         // counts still frames, so the page knows when what is under the pointer may have changed
  let scene = null;
  let lastKey = null;

  function resize(width, height, dpr) {
    pixelRatio = dpr;
    const w = Math.max(1, Math.round(width * dpr)), h = Math.max(1, Math.round(height * dpr));
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
  }

  function begin(g, viewport) {
    paintPaper(g, pixelRatio, viewport.focus);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1;
    g.setTransform(viewport.paintScale, 0, 0, viewport.paintScale, 0, 0);
    g.lineCap = g.lineJoin = 'round';
  }

  const inView = (view) => ({ at }) => {
    const [X, Y] = P(at[0], at[1], 0);
    return X > -4 && Y > -4 && X < view.size[0] + 4 && Y < view.size[1] + 4;
  };

  // While the camera moves: the print, then the standers and the movers together, in one order, straight to the
  // canvas. Returns true when some sprites are stale.
  function paintMoving(viewport) {
    begin(ctx, viewport);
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
  function paintStill(key, viewport) {
    const width = canvas.width, height = canvas.height;
    if (!still || still.canvas.width !== width || still.canvas.height !== height) {
      still = { canvas: surface(width, height) };
    }
    const g = still.canvas.getContext('2d');
    begin(g, viewport);
    const view = viewOf();
    sprites.begin();
    drawModel(g, scene.flat, view);
    const shown = scene.standers.filter((stander) => screenBox(view.rows, stander.box, view.size));
    const ordered = orderParts(shown, camV(), P);
    const frame = groundFrame(camV());
    const entries = ordered.map((stander) => ({ stander, geo: placeOf(stander, frame, P) }));
    for (const { stander } of entries) stander.paint(g, view, env);
    const pending = sprites.end();
    Object.assign(still, {
      key, entries, near: screenIndex(entries), frame, stale: pending > 0, rasters: new Map(), view, items: null,
      halos: new Map(),
    });
    version++;
  }

  // The standers of the still frame in paint order, each with its index, its Object id (null for a planting or a
  // house that is no session) and the screen box of its raster.
  function itemsOf() {
    if (still.items) return still.items;
    still.items = still.entries.map((entry, index) => ({
      id: entry.stander.object ?? null, index, entry, box: screenBox(still.view.rows, entry.stander.box) ?? entry.geo.sb,
    }));
    return still.items;
  }

  // The Object under a point of the canvas (css pixels), or null. The nearest stander whose ink is there wins, so a
  // planting or a plain house in front of an Object hides it here as it does on the canvas. Only a still frame can be
  // picked from: while the camera moves this is null.
  function pick(x, y) {
    if (!still?.entries || !scene) return null;
    const view = still.view;
    const point = [x / view.ppu, y / view.ppu];
    const hit = pickFront(itemsOf(), point, ({ entry }) => {
      const raster = rasterOf(entry, view);
      if (!raster.mask) {
        const g = raster.canvas.getContext('2d');
        raster.mask = alphaMask(g.getImageData(0, 0, raster.canvas.width, raster.canvas.height));
      }
      const scale = view.paintScale;
      return maskHit(raster.mask, (point[0] - raster.x) * scale, (point[1] - raster.y) * scale, HIT_RADIUS * view.dpr);
    });
    return hit ? hit.id : null;
  }

  // A raster's silhouette in one colour, grown by r device pixels: the raster stamped round a circle, then tinted.
  function ringOf(raster, r, colour, pad) {
    const { width, height } = raster.canvas;
    const canvas = surface(width + 2 * pad, height + 2 * pad);
    const g = canvas.getContext('2d');
    for (let i = 0; i < HALO_STEPS; i++) {
      const a = (i / HALO_STEPS) * Math.PI * 2;
      g.drawImage(raster.canvas, pad + Math.cos(a) * r, pad + Math.sin(a) * r);
    }
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = colour;
    g.fillRect(0, 0, canvas.width, canvas.height);
    return canvas;
  }

  // The outline of one Object for one kind of highlight, drawn once per still frame.
  function haloOf(item, kind, view) {
    const key = `${item.index}:${kind}`;
    let halo = still.halos.get(key);
    if (halo) return halo;
    const raster = rasterOf(item.entry, view);
    const { rings, xray } = HALOS[kind];
    const pad = Math.ceil(rings[0].r * view.dpr) + 1;
    const canvas = surface(raster.canvas.width + 2 * pad, raster.canvas.height + 2 * pad);
    const g = canvas.getContext('2d');
    let inner = null;
    for (const { r, colour } of rings) g.drawImage(inner = ringOf(raster, r * view.dpr, colour, pad), 0, 0);
    // The ink line alone: the innermost ring with the Object cut out of it.
    const edge = inner.getContext('2d');
    edge.globalCompositeOperation = 'destination-out';
    edge.drawImage(raster.canvas, pad, pad);
    const p = pad / view.paintScale;
    halo = { canvas, edge: inner, xray, raster, x: raster.x - p, y: raster.y - p, w: raster.w + 2 * p, h: raster.h + 2 * p };
    still.halos.set(key, halo);
    return halo;
  }

  // Outlines one Object over the copied frame: its halo, the Object again over it, and every stander painted after
  // it in the still frame (so in front of it) again over both, clipped to the halo. What hid it still hides it.
  function paintHalo(id, kind, view) {
    const items = itemsOf();
    const item = items.find((candidate) => candidate.id === id);
    if (!item) return;
    const halo = haloOf(item, kind, view);
    const area = [halo.x, halo.y, halo.x + halo.w, halo.y + halo.h];
    ctx.drawImage(halo.canvas, halo.x, halo.y, halo.w, halo.h);
    const { raster } = halo;
    ctx.drawImage(raster.canvas, raster.x, raster.y, raster.w, raster.h);
    ctx.save();
    ctx.beginPath();
    ctx.rect(area[0], area[1], halo.w, halo.h);
    ctx.clip();
    for (let index = item.index + 1; index < items.length; index++) {
      const { entry, box } = items[index];
      if (!boxesMeet(box, area)) continue;
      const front = rasterOf(entry, view);
      ctx.drawImage(front.canvas, front.x, front.y, front.w, front.h);
    }
    ctx.globalAlpha = halo.xray;
    ctx.drawImage(halo.edge, halo.x, halo.y, halo.w, halo.h);
    ctx.restore();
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

  // stage: { key, viewport, scene, highlight }. key must change whenever the camera or the scene does; highlight
  // ({ hover, selected }: Object ids or null) does not, and repaints only the outlines. Returns true when the page
  // should paint again soon: some sprites are stale, or the camera has just stopped.
  function paint({ key, viewport, scene: next, highlight = null }) {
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
      paintMoving(viewport);
      return true;
    }
    if (!still || still.key !== key || still.stale) paintStill(key, viewport);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.drawImage(still.canvas, 0, 0);
    ctx.setTransform(viewport.paintScale, 0, 0, viewport.paintScale, 0, 0);
    ctx.lineCap = ctx.lineJoin = 'round';
    // The hovered Object under the selected one, so the selected outline wins where they meet.
    if (highlight?.hover != null && highlight.hover !== highlight.selected) paintHalo(highlight.hover, 'hover', still.view);
    if (highlight?.selected != null) paintHalo(highlight.selected, 'selected', still.view);
    if (scene.movers.length) {
      const view = viewOf();
      const shown = scene.movers.map((mover) => ({ mover, place: mover.place() })).filter(({ place }) => inView(view)(place));
      const V = camV();
      const depth = ({ place: { at } }) => at[0] * V[0] + at[1] * V[1];
      shown.sort((a, b) => depth(a) - depth(b));
      for (const { mover, place } of shown) paintMover(mover, place, view);
    }
    return still.stale;
  }

  return { resize, paint, pick, version: () => (still?.entries ? version : -1) };
}
