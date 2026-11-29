// The world page: reads the session summaries and mapping file, draws the selected layers, and lists what could
// not be used. Read-only. It calls no AI model.
//
// Drag to turn the world, shift-drag or right-drag to move over it, and scroll to zoom toward the pointer. Paints are
// asked for, not made, by the input handlers: the next animation frame makes one paint for all that came in since.
import { createPainter } from './app/painter.js';
import { makeCameraRig } from './app/camera.js';
import { setViewport, viewOf } from './app/projection.js';
import { addSwitch, describeProblems, listInto } from './app/hud.js';
import { readWorldData } from './data/read.js';
import { buildScene } from './layers/dispatch.js';
import { setDetailTime } from './layers/details/render.js';
import { buildLayers, DEFAULT_LAYER_CHOICE, LAYER_CHOICES, visibleLayers } from './layers/index.js';
import { DEFAULT_STYLE } from './layers/objects/style/index.js';

const $ = (id) => document.getElementById(id);
const BACKDROP = '#e8dcc4';
const LAYER_NAMES = LAYER_CHOICES.map(({ value }) => value);
const LAYER_LABELS = Object.fromEntries(LAYER_CHOICES.map(({ value, label }) => [value, label]));

// The ground point under a point of the drawing, from the projection of the last paint.
function groundAt(view, X, Y) {
  const [a, b, , c, d, e, , f] = view.rows;
  const det = a * e - b * d;
  const u = X - c, v = Y - f;
  return [(e * u - b * v) / det, (a * v - d * u) / det];
}

async function main() {
  const { summaries, mapping, warnings } = await readWorldData();

  const canvas = $('world');
  const painter = createPainter(canvas);
  const cameraRig = makeCameraRig({});

  let view = DEFAULT_LAYER_CHOICE;
  let results = null, scene = null, bounds = null;
  let dataVersion = 0, detailSeconds = 0;
  let paused = false, dirty = true;

  function size() {
    return { width: Math.max(1, innerWidth), height: Math.max(1, innerHeight), dpr: Math.min(devicePixelRatio || 1, 2) };
  }

  // The still frame is valid only for the view it was painted in: the key changes with any digit of the camera.
  function cameraKey(cam, { width, height, dpr }) {
    return [cam.yaw, cam.pitch, cam.zoom, cam.target[0], cam.target[1], width, height, dpr, dataVersion].join(',');
  }

  let lastView = null;
  function paintNow() {
    dirty = false;
    if (!scene) return;
    const { width, height, dpr } = size();
    const cam = cameraRig.state();
    painter.resize(width, height, dpr);
    const viewport = setViewport({
      width, height, dpr, yaw: cam.yaw, pitch: cam.pitch, target: cam.target, bounds, zoom: cam.zoom,
    });
    lastView = viewOf();
    const stale = painter.paint({ key: cameraKey(cam, { width, height, dpr }), viewport, background: BACKDROP, scene });
    if (stale) dirty = true;
  }

  function clear() {
    const { width, height, dpr } = size();
    painter.resize(width, height, dpr);
    const context = canvas.getContext('2d');
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = BACKDROP;
    context.fillRect(0, 0, canvas.width, canvas.height);
  }

  // Rebuilds the world from the summaries in hand. The next frame paints it.
  function show() {
    detailSeconds = 0;
    dataVersion++;
    if (!summaries.length) {
      results = null;
      scene = null;
      clear();
      return;
    }
    results = buildLayers(view, summaries, mapping);
    scene = buildScene({ visible: visibleLayers(view), results, style: DEFAULT_STYLE });
    bounds = results.base.bounds;
    cameraRig.frame(bounds);
    updateMotionButton();
    dirty = true;
  }

  const motionPreference = matchMedia('(prefers-reduced-motion: reduce)');
  const motionButton = document.createElement('button');
  motionButton.type = 'button';
  const moving = () => Boolean(scene?.movers.length) && !paused && !motionPreference.matches;
  function updateMotionButton() {
    motionButton.hidden = !scene?.movers.length || motionPreference.matches;
    motionButton.textContent = paused ? 'Resume details' : 'Pause details';
  }
  motionButton.addEventListener('click', () => {
    paused = !paused;
    updateMotionButton();
  });
  motionPreference.addEventListener('change', updateMotionButton);

  function status() {
    const records = results?.base.points ?? [];
    $('status').textContent = records.length === 0
      ? 'No sessions yet: the summaries folder is empty.'
      : `${records.length} session${records.length === 1 ? '' : 's'}`;
    listInto($('problems'), describeProblems(warnings, records));
  }

  show();
  status();
  addSwitch('Layers', LAYER_NAMES, LAYER_LABELS, DEFAULT_LAYER_CHOICE, (next) => {
    view = next;
    show();
    status();
  });
  $('panel').append(motionButton);

  addEventListener('resize', () => { dirty = true; });

  let drag = null;
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  canvas.addEventListener('pointerdown', (event) => {
    drag = { x: event.clientX, y: event.clientY, pan: event.shiftKey || event.button === 2 };
    canvas.setPointerCapture?.(event.pointerId);
  });
  canvas.addEventListener('pointerup', () => { drag = null; });
  canvas.addEventListener('pointercancel', () => { drag = null; });
  canvas.addEventListener('pointermove', (event) => {
    if (!drag) return;
    const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
    drag.x = event.clientX;
    drag.y = event.clientY;
    if (drag.pan && lastView) {
      const [x0, z0] = groundAt(lastView, 0, 0);
      const [x1, z1] = groundAt(lastView, dx / lastView.ppu, dy / lastView.ppu);
      cameraRig.pan(x0 - x1, z0 - z1);
    } else {
      cameraRig.orbit(dx, dy);
    }
    dirty = true;
  });
  canvas.addEventListener('wheel', (event) => {
    const factor = cameraRig.zoomBy(Math.exp(-Math.max(-120, Math.min(120, event.deltaY)) * 0.0018));
    // Zoom toward the pointer: the ground point under it stays under it.
    if (lastView && factor !== 1) {
      const rect = canvas.getBoundingClientRect();
      const [gx, gz] = groundAt(lastView, (event.clientX - rect.left) / lastView.ppu, (event.clientY - rect.top) / lastView.ppu);
      const [tx, tz] = cameraRig.state().target;
      cameraRig.pan((gx - tx) * (1 - 1 / factor), (gz - tz) * (1 - 1 / factor));
    }
    dirty = true;
    event.preventDefault();
  }, { passive: false });

  // The still world is painted on demand; only moving details ask for a paint every frame.
  let lastFrame = null;
  const loop = (timestamp) => {
    if (moving()) {
      if (lastFrame !== null) {
        // Do not fast-forward the details when returning to a suspended tab.
        detailSeconds += Math.min(timestamp - lastFrame, 100) / 1000;
        setDetailTime(detailSeconds);
        dirty = true;
      }
      lastFrame = timestamp;
    } else {
      lastFrame = null;
    }
    if (dirty) paintNow();
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

main().catch((err) => {
  $('status').textContent = 'The world could not be loaded.';
  listInto($('problems'), [err.message]);
  console.error(err);
});
