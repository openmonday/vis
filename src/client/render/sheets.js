// The surface textures that turn with a roof: kawara, pantile, slate, copper and plain tiles. Each is one square tile
// drawn once on a canvas and repeated by a pattern. Ported from the pocket-city kit (PolyForm Noncommercial 1.0.0,
// April Zhu, assets/kit/city.js paintSheet); see NOTICE.md. The tile is drawn into a context given by the caller.
export const SHEET_SIZE = 256;
export const SHEET_NAMES = Object.freeze(['kawara', 'pantile', 'slate', 'copper', 'tile']);

// The size, in ink units, of one repeat of each texture. Copper is finer; the tiles are coarser.
export const SHEET_PITCH = Object.freeze({ copper: 3.6, kawara: 2.6, pantile: 2.6, slate: 4.6, tile: 4.6 });

// A stable pseudo-random value in [0, 1) for a seed, so a tile is the same every time it is drawn.
const rnd = (s) => { const v = Math.sin(s * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };

export function drawSheetTile(ink, name) {
  const size = SHEET_SIZE;
  if (name === 'copper') {
    for (let row = 0; row < 24; row++) for (let col = 0; col < 24; col++) {
      const x = (col + (row % 2) * 0.5) * size / 24, y = (row + 0.5) * size / 24;
      ink.fillStyle = 'rgba(117,63,57,.47)';
      ink.beginPath(); ink.arc(x, y, 1.45, 0, Math.PI * 2); ink.fill();
    }
  } else if (name === 'pantile' || name === 'kawara') { // rows of rolled tiles running down the slope
    for (let col = 0; col < 16; col++) {
      const x = col * 16;
      ink.fillStyle = 'rgba(60,58,70,.20)'; ink.fillRect(x, 0, 3.2, size);
      ink.fillStyle = 'rgba(255,246,226,.10)'; ink.fillRect(x + 6, 0, 4, size);
    }
    for (let row = 0; row < 8; row++) { ink.fillStyle = 'rgba(60,58,70,.12)'; ink.fillRect(0, row * 32, size, 1.6); }
  } else if (name === 'slate') {
    for (let row = 0; row < 16; row++) for (let col = -1; col < 12; col++) {
      const x = (col + (row % 2) * 0.5) * 24, y = row * 16, r = rnd(row * 13 + col);
      ink.fillStyle = `rgba(58,62,74,${0.05 + r * 0.12})`; ink.fillRect(x + 0.6, y + 0.6, 23, 15);
      ink.fillStyle = 'rgba(40,44,55,.2)'; ink.fillRect(x, y + 15, 24, 1);
    }
  } else { // plain tiles
    for (let row = 0; row < 12; row++) for (let col = -1; col < 8; col++) {
      const x = (col + (row % 2) * 0.5) * 32, y = row * size / 12, r = rnd(row * 17 + col + 103);
      ink.fillStyle = r > 0.48 ? `rgba(247,229,204,${0.04 + r * 0.11})` : `rgba(68,72,82,${0.06 + r * 0.15})`;
      ink.fillRect(x + 0.75, y + 0.75, 30.8, size / 12 - 1.3);
      ink.fillStyle = 'rgba(62,68,77,.23)'; ink.fillRect(x, y + size / 12 - 1.25, 32, 1.25); ink.fillRect(x, y, 1, size / 12);
    }
  }
}

// Lays a repeating tile on a surface: clipped to its outline (a Path2D in drawing units), in the surface's own frame
// (matrix), over its extent in that frame (bounds). The pattern repeats every pitch ink units, whatever the tile's size.
const tiles = new Map();
function tileOf(name) {
  if (!tiles.has(name)) {
    const canvas = typeof OffscreenCanvas === 'function'
      ? new OffscreenCanvas(SHEET_SIZE, SHEET_SIZE)
      : Object.assign(document.createElement('canvas'), { width: SHEET_SIZE, height: SHEET_SIZE });
    drawSheetTile(canvas.getContext('2d'), name);
    tiles.set(name, canvas);
  }
  return tiles.get(name);
}

const patterns = new WeakMap();
export function paintSheet(ctx, { path, name, matrix, bounds }) {
  const tile = tileOf(name), pitch = SHEET_PITCH[name] ?? 4.6;
  const [l, t, r, b] = bounds;
  let byName = patterns.get(ctx);
  if (!byName) patterns.set(ctx, byName = new Map());
  if (!byName.has(name)) byName.set(name, ctx.createPattern(tile, 'repeat'));
  ctx.save();
  ctx.clip(path);
  ctx.transform(...matrix);
  ctx.scale(pitch / tile.width, pitch / tile.height);
  const scale = tile.width / pitch;
  ctx.fillStyle = byName.get(name);
  ctx.fillRect(l * scale, t * scale, (r - l) * scale, (b - t) * scale);
  ctx.restore();
}
