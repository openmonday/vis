// The world page: reads the session summaries and mapping file, draws the selected layers, and lists what could
// not be used. Read-only. It calls no AI model.
import { paint, createPainter } from './app/painter.js';
import { makeCameraRig } from './app/camera.js';
import { setViewport } from './app/projection.js';
import { addSwitch, describeProblems, listInto } from './app/hud.js';
import { readWorldData } from './data/read.js';
import { buildStage } from './layers/dispatch.js';
import { setDetailTime } from './layers/details/render.js';
import { buildLayers, DEFAULT_LAYER_CHOICE, LAYER_CHOICES, visibleLayers } from './layers/index.js';
import { DEFAULT_STYLE } from './layers/objects/style/index.js';
import { DEFAULT_LAYOUT, LAYOUT_NAMES } from './layers/base/layout/index.js';
import { CONTAINMENT_NAMES, DEFAULT_CONTAINMENT } from './layers/base/containment.js';

const $ = (id) => document.getElementById(id);
const BACKDROP = '#e8dcc4';
const LAYER_NAMES = LAYER_CHOICES.map(({ value }) => value);
const LAYER_LABELS = Object.fromEntries(LAYER_CHOICES.map(({ value, label }) => [value, label]));

// The names shown in the layout switch.
const LAYOUT_LABELS = {
  force: 'force-directed',
};

// The names shown in the region shape switch.
const CONTAINMENT_LABELS = {
  circle: 'region circle',
  box: 'bounding box',
};

async function main() {
  const { summaries, mapping, warnings } = await readWorldData();

  const canvas = document.getElementById('world');
  const painter = createPainter(canvas);
  const cameraRig = makeCameraRig({});

  // What is on the page now. `data` changes only when the summaries do.
  let current = { layout: DEFAULT_LAYOUT, containment: DEFAULT_CONTAINMENT, view: DEFAULT_LAYER_CHOICE };
  let results = null, bounds = null, visible = [];
  let dataVersion = 0, detailSeconds = 0, animations = false;
  let paused = false, dirty = true;

  function size() {
    return { width: Math.max(1, innerWidth), height: Math.max(1, innerHeight), dpr: Math.min(devicePixelRatio || 1, 2) };
  }

  // The camera decides when the compiled markup is stale: projected paths are only valid for the view they were built in.
  function cameraKey(cam, { width, height, dpr }) {
    return [cam.yaw.toFixed(3), cam.pitch.toFixed(3), cam.zoom.toFixed(4), width, height, dpr, dataVersion].join(',');
  }

  function paintNow() {
    if (!results) return;
    const { width, height, dpr } = size();
    const cam = cameraRig.state();
    const key = cameraKey(cam, { width, height, dpr });
    painter.resize(width, height, dpr);
    const viewport = setViewport({
      width, height, dpr, yaw: cam.yaw, pitch: cam.pitch, target: cam.target, bounds, zoom: cam.zoom,
    });
    // The layers are projected, so they are laid out after the viewport is set. A building's windows are quads on
    // its own wall: they only mean anything at the angle they are built for.
    const stage = buildStage({ visible, results, style: DEFAULT_STYLE });
    animations = stage.standers.some((part) => part.live);
    updateMotionButton();
    paint({ viewport, key, background: BACKDROP, flat: stage.flat, standers: stage.standers });
    dirty = false;
  }

  // Rebuilds the world from the summaries in hand, then paints it.
  function show() {
    detailSeconds = 0;
    animations = false;
    dataVersion++;
    if (!summaries.length) {
      results = null;
      visible = [];
      const { width, height, dpr } = size();
      painter.resize(width, height, dpr);
      const context = canvas.getContext('2d');
      context.setTransform(1, 0, 0, 1, 0, 0);
      context.fillStyle = BACKDROP;
      context.fillRect(0, 0, canvas.width, canvas.height);
      dirty = false;
      return;
    }
    const view = current.view;
    results = buildLayers(view, summaries, mapping, current.layout, current.containment);
    visible = visibleLayers(view);
    bounds = results.base.bounds;
    cameraRig.frame(bounds);
    updateMotionButton();
    dirty = true;
  }

  const motionPreference = matchMedia('(prefers-reduced-motion: reduce)');
  const motionButton = document.createElement('button');
  motionButton.type = 'button';
  function updateMotionButton() {
    motionButton.hidden = !animations || motionPreference.matches;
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
  addSwitch('Layers', LAYER_NAMES, LAYER_LABELS, DEFAULT_LAYER_CHOICE, (view) => {
    current = { ...current, view };
    show();
    status();
    paintNow();
  });
  addSwitch('Layout', LAYOUT_NAMES, LAYOUT_LABELS, DEFAULT_LAYOUT, (layout) => {
    current = { ...current, layout };
    show();
    status();
    paintNow();
  });
  addSwitch('Region shape', CONTAINMENT_NAMES, CONTAINMENT_LABELS, DEFAULT_CONTAINMENT, (containment) => {
    current = { ...current, containment };
    show();
    status();
    paintNow();
  });
  $('panel').append(motionButton);

  addEventListener('resize', () => { dirty = true; paintNow(); });

  let drag = null;
  canvas.addEventListener('pointerdown', (event) => { drag = { x: event.clientX, y: event.clientY }; });
  addEventListener('pointerup', () => { drag = null; });
  addEventListener('pointermove', (event) => {
    if (!drag) return;
    cameraRig.orbit(event.clientX - drag.x, event.clientY - drag.y);
    drag.x = event.clientX;
    drag.y = event.clientY;
    paintNow();
  });
  canvas.addEventListener('wheel', (event) => {
    cameraRig.zoomBy(Math.exp(-Math.max(-120, Math.min(120, event.deltaY)) * 0.0018));
    paintNow();
    event.preventDefault();
  }, { passive: false });

  // The ink drawing is static unless the details move: repaint on demand, and only then every frame.
  let lastFrame = null;
  const loop = (timestamp) => {
    if (animations && !paused && !motionPreference.matches) {
      if (lastFrame !== null) {
        // Do not fast-forward the details when returning to a suspended tab.
        detailSeconds += Math.min(timestamp - lastFrame, 100) / 1000;
        setDetailTime(detailSeconds);
        dirty = true;
      }
      lastFrame = timestamp;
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
