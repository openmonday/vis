// The paper behind the world: a warm sheet, lit softly where the world sits and a little deeper at the edges, with a
// fine dot grid and a faint grain. Drawn on the canvas itself, in device pixels, so the canvas stays opaque and its
// translucent layers blend as they would over a flat colour. The sheet is made once per canvas size and focus, and
// every paint copies it.

export const PAPER = '#f3efe5';
const LIT = '#f8f5ee';   // under the world
const EDGE = '#ebe6d9';  // in the far corners
const DOT = 'rgba(118, 108, 84, 0.26)';
const TILE = 20;         // css pixels between dots
const GRAIN = 0.045;     // the grain's strongest alpha

let grainTile = null;
let sheet = null;

// A small tile of random light and dark specks, made once.
function grain() {
  if (grainTile) return grainTile;
  const size = 160;
  grainTile = document.createElement('canvas');
  grainTile.width = grainTile.height = size;
  const g = grainTile.getContext('2d');
  const image = g.createImageData(size, size);
  let seed = 7;
  const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < image.data.length; i += 4) {
    const v = random() < 0.5 ? 40 : 255;
    image.data[i] = image.data[i + 1] = image.data[i + 2] = v;
    image.data[i + 3] = Math.round(random() * GRAIN * 255);
  }
  g.putImageData(image, 0, 0);
  return grainTile;
}

function dots(g, dpr) {
  const size = Math.max(1, Math.round(TILE * dpr));
  const tile = document.createElement('canvas');
  tile.width = tile.height = size;
  const t = tile.getContext('2d');
  t.fillStyle = DOT;
  t.beginPath();
  t.arc(size / 2, size / 2, 0.7 * dpr, 0, Math.PI * 2);
  t.fill();
  return g.createPattern(tile, 'repeat');
}

function makeSheet(width, height, dpr, [fx, fy]) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const g = canvas.getContext('2d');
  const cx = fx * dpr, cy = fy * dpr;
  const reach = Math.hypot(Math.max(cx, width - cx), Math.max(cy, height - cy));
  const light = g.createRadialGradient(cx, cy, 0, cx, cy, reach);
  light.addColorStop(0, LIT);
  light.addColorStop(0.55, PAPER);
  light.addColorStop(1, EDGE);
  g.fillStyle = light;
  g.fillRect(0, 0, width, height);
  g.fillStyle = dots(g, dpr);
  g.fillRect(0, 0, width, height);
  g.fillStyle = g.createPattern(grain(), 'repeat');
  g.fillRect(0, 0, width, height);
  return canvas;
}

// Fills the whole canvas of g with the paper. focus is the css pixel the light is centred on; the default is the
// middle of the canvas. Leaves the transform as it found it.
export function paintPaper(g, dpr, focus) {
  const { width, height } = g.canvas;
  const [fx, fy] = focus ?? [width / dpr / 2, height / dpr / 2];
  const key = `${width}x${height}@${dpr}:${Math.round(fx)},${Math.round(fy)}`;
  if (sheet?.key !== key) sheet = { key, canvas: makeSheet(width, height, dpr, [fx, fy]) };
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalAlpha = 1;
  g.globalCompositeOperation = 'copy';
  g.drawImage(sheet.canvas, 0, 0);
  g.restore();
}
