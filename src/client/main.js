// The world page: reads the session summaries and mapping file, draws the selected layers, and lists what could
// not be used. Read-only. It calls no AI model.
//
// Drag to turn the world, shift-drag or right-drag to move over it, and scroll to zoom toward the pointer. Paints are
// asked for, not made, by the input handlers: the next animation frame makes one paint for all that came in since.
//
// Hovering an Object shows its date and summary beside the pointer; clicking it opens its Q&A exchanges in a sheet on
// the right. A press that moves more than a few pixels is a drag, never a click.
import { createPainter } from './app/painter.js';
import { createInspector, createNote } from './app/inspector.js';
import { SLOP, isClick } from './app/pick.js';
import { makeCameraRig } from './app/camera.js';
import { paintPaper } from './app/paper.js';
import { fitScale, setViewport, viewOf } from './app/projection.js';
import { project } from './app/ink.js';
import { createRegionLabels } from './app/labels.js';
import { coveredInsets, createPanel, describeProblems, listInto } from './app/hud.js';
import { layerRows, themeRows } from './app/panel-rows.js';
import { readWorldData } from './data/read.js';
import { loadTown } from './towns/index.js';
import { buildScene } from './layers/dispatch.js';
import { setDetailTime } from './layers/details/render.js';
import { buildLayers, DEFAULT_LAYER, LAYER_ORDER, visibleLayers } from './layers/index.js';
import { DEFAULT_STYLE } from './layers/objects/style/index.js';

const $ = (id) => document.getElementById(id);
const FLIGHT_MS = 700;
// A theme region flown to fills this share of the free canvas.
const REGION_FILL = 0.62;

// The ground point under a point of the drawing, from the projection of the last paint.
function groundAt(view, X, Y) {
  const [a, b, , c, d, e, , f] = view.rows;
  const det = a * e - b * d;
  const u = X - c, v = Y - f;
  return [(e * u - b * v) / det, (a * v - d * u) / det];
}

async function main() {
  const { summaries, mapping, warnings } = await readWorldData();
  // The real towns the world may be laid out on (?town=portofino for one, or all of them by default).
  const town = await loadTown(location.search);

  const canvas = $('world');
  const painter = createPainter(canvas);
  const cameraRig = makeCameraRig({});

  let view = DEFAULT_LAYER;
  let results = null, scene = null, bounds = null;
  let dataVersion = 0, detailSeconds = 0;
  let paused = false, dirty = true, selected = null;
  let inset = { left: 0, top: 0, right: 0, bottom: 0 };
  // The Objects by id; the one under the pointer (hover) and the one whose sheet is open (inspected).
  let objectsById = new Map(), hover = null, inspected = null;
  // The pointer over the canvas (css pixels), and whether the hover waits for it to move again (after a drag or a
  // zoom). pickedAt: the still frame the hover was last found in.
  let pointer = null, quiet = false, pickedAt = -1;
  // The press in progress: where it began, and whether it has become a drag.
  let drag = null;

  const motionPreference = matchMedia('(prefers-reduced-motion: reduce)');
  const moving = () => Boolean(scene?.movers.length) && !paused && !motionPreference.matches;

  function size() {
    return { width: Math.max(1, innerWidth), height: Math.max(1, innerHeight), dpr: Math.min(devicePixelRatio || 1, 2) };
  }

  // The still frame is valid only for the view it was painted in: the key changes with any digit of the camera.
  function cameraKey(cam, { width, height, dpr }) {
    return [cam.yaw, cam.pitch, cam.zoom, cam.target[0], cam.target[1], width, height, dpr, dataVersion,
      inset.left, inset.top, inset.right, inset.bottom].join(',');
  }

  // The world is fitted beside the panel, not under it. Measured again whenever the page or a panel changes size.
  const sheets = [...document.querySelectorAll('#panel .sheet')];
  function measure() {
    const { width, height } = size();
    const rects = sheets.filter((sheet) => !sheet.hidden).map((sheet) => sheet.getBoundingClientRect());
    const next = coveredInsets(rects, width, height);
    if (['left', 'top', 'right', 'bottom'].some((side) => next[side] !== inset[side])) {
      inset = next;
      dirty = true;
    }
  }
  const observer = new ResizeObserver(measure);
  for (const sheet of sheets) observer.observe(sheet);

  let lastView = null;
  function paintNow() {
    dirty = false;
    if (!scene) return;
    const { width, height, dpr } = size();
    const cam = cameraRig.state();
    painter.resize(width, height, dpr);
    const viewport = setViewport({
      width, height, dpr, yaw: cam.yaw, pitch: cam.pitch, target: cam.target, bounds, zoom: cam.zoom, inset,
    });
    lastView = viewOf();
    labels.place(lastView);
    const highlight = { hover, selected: inspected };
    const stale = painter.paint({ key: cameraKey(cam, { width, height, dpr }), viewport, scene, highlight });
    if (stale) dirty = true;
    // A new still frame may hold another Object under a pointer that has not moved.
    if (pointer && !drag && !quiet && painter.version() !== pickedAt) updateHover();
  }

  function clear() {
    const { width, height, dpr } = size();
    painter.resize(width, height, dpr);
    const freeW = width - inset.left - inset.right, freeH = height - inset.top - inset.bottom;
    paintPaper(canvas.getContext('2d'), dpr, [inset.left + freeW / 2, inset.top + freeH / 2]);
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
    results = buildLayers(view, summaries, mapping, { town });
    labels.set(results.base.centroids);
    legend(results.base.points);
    scene = buildScene({ visible: visibleLayers(view), results, style: DEFAULT_STYLE });
    // Objects are shown only from the objects layer up; below it nothing can be hovered or opened.
    objectsById = new Map(visibleLayers(view).includes('objects') ? (results.objects ?? []).map((record) => [record.id, record]) : []);
    setHover(null);
    if (inspected !== null && objectsById.has(inspected)) inspector.open(objectsById.get(inspected));
    else closeSheet();
    // A new layer choice keeps the view; only new map bounds frame the camera again.
    const next = results.base.bounds;
    if (!bounds || ['minX', 'maxX', 'minZ', 'maxZ'].some((side) => next[side] !== bounds[side])) {
      cameraRig.frame(next);
      selected = null;
    }
    bounds = next;
    dirty = true;
  }

  // The names of the regions over the world, and the key to the colours and heights.
  const labels = createRegionLabels($('labels'));
  function legend(points) {
    const dates = points.flatMap(({ sessions = [] }) => sessions.map(({ date }) => date)).sort();
    const month = (date) => new Date(`${date}T00:00:00Z`).toLocaleDateString(undefined, { month: 'short', year: 'numeric', timeZone: 'UTC' });
    $('legend-from').textContent = dates.length ? month(dates[0]) : '';
    $('legend-to').textContent = dates.length ? month(dates.at(-1)) : '';
  }

  // The hover note and the Q&A sheet.
  const note = createNote($('note'));
  const inspector = createInspector($('inspector'), { onClose: () => closeSheet() });

  function setHover(id) {
    if (id !== hover) {
      hover = id;
      dirty = true;
    }
    canvas.classList.toggle('over-object', hover !== null);
    // The open Object needs no note: its sheet already says more.
    if (hover === null || hover === inspected || !pointer) note.hide();
    else note.show(objectsById.get(hover), pointer.x, pointer.y);
  }

  // What is under the pointer now, from the last still frame (none while the camera moves).
  function updateHover() {
    pickedAt = painter.version();
    const id = pointer ? painter.pick(pointer.x, pointer.y) : null;
    setHover(id !== null && objectsById.has(id) ? id : null);
  }

  function openSheet(id) {
    inspected = id;
    inspector.open(objectsById.get(id));
    setHover(hover);
    reveal(objectsById.get(id));
    dirty = true;
  }

  // The sheet lies over the world without refitting it, so it may cover the Object it is about: then the camera
  // glides, at the same zoom, until the Object stands in the middle of the canvas the sheet leaves free (beside the
  // sheet on a wide page, above it on a narrow one).
  function reveal(record) {
    if (!record || !lastView) return;
    const sheet = $('inspector').getBoundingClientRect();
    const { width, height } = size();
    const { ppu } = lastView;
    const [X, Y] = project(lastView.rows, record.x, record.z, (record.height ?? 0) / 2).map((v) => v * ppu);
    const margin = 24;
    if (X < sheet.left - margin || X > sheet.right + margin || Y < sheet.top - margin || Y > sheet.bottom + margin) return;
    const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), Math.max(lo, hi));
    const below = sheet.width > width * 0.6;
    const to = below
      ? [clamp(X, inset.left + margin, width - inset.right - margin), (inset.top + sheet.top) / 2]
      : [(inset.left + sheet.left) / 2, clamp(Y, inset.top + margin, height - inset.bottom - margin)];
    // A pan moves every point of the screen alike, so the ground under the Object's point is carried to the ground
    // under the free point.
    const [ox, oz] = groundAt(lastView, X / ppu, Y / ppu);
    const [fx, fz] = groundAt(lastView, to[0] / ppu, to[1] / ppu);
    const [tx, tz] = cameraRig.state().target;
    cameraRig.flyTo([tx + ox - fx, tz + oz - fz], flight());
    dirty = true;
  }

  function closeSheet() {
    if (inspected === null) return;
    inspected = null;
    inspector.close();
    setHover(hover);
    dirty = true;
  }

  const updatePanel = createPanel({
    onLayer(id) {
      view = id;
      show();
      renderAll();
    },
    onTheme(label) {
      if (label === selected) flyHome();
      else flyToRegion(label);
      renderAll();
    },
    onMotion() {
      paused = !paused;
      renderAll();
    },
  });

  // The panel shows the state in hand: the layer stack, the theme regions, the status and the problems.
  function renderAll() {
    const records = results?.base.points ?? [];
    updatePanel({
      layers: layerRows(view, LAYER_ORDER),
      themes: results ? themeRows(results.base) : [],
      selected,
      // The tally counts sessions; an Object may hold several.
      sessions: records.reduce((sum, record) => sum + (record.count ?? 1), 0),
      motion: { shown: Boolean(scene?.movers.length) && !motionPreference.matches, paused },
      status: summaries.length === 0 ? 'No sessions yet: the summaries folder is empty.' : '',
      problems: describeProblems(warnings, records),
    });
    measure();
  }

  const flight = () => ({ duration: motionPreference.matches ? 0 : FLIGHT_MS });

  // Glides to a theme region's district and zooms until it fills most of the free canvas.
  function flyToRegion(label) {
    const row = results && themeRows(results.base).find((r) => r.label === label);
    if (!row || !lastView) return;
    const { width, height } = size();
    const freeW = width - inset.left - inset.right, freeH = height - inset.top - inset.bottom;
    const zoom = (fitScale(row.rect, freeW, freeH) / fitScale(bounds, freeW, freeH)) * REGION_FILL / 0.9;
    const { minX, maxX, minZ, maxZ } = row.rect;
    cameraRig.flyTo([(minX + maxX) / 2, (minZ + maxZ) / 2], { zoom: Math.max(1, zoom), ...flight() });
    selected = label;
    dirty = true;
  }

  // Back to the whole world.
  function flyHome() {
    if (!bounds) return;
    cameraRig.flyTo([(bounds.minX + bounds.maxX) / 2, (bounds.minZ + bounds.maxZ) / 2], { zoom: 1, ...flight() });
    selected = null;
    dirty = true;
  }

  motionPreference.addEventListener('change', renderAll);
  addEventListener('keydown', (event) => {
    // Escape closes the sheet first; with no sheet open it leaves the theme region flown to.
    if (event.key === 'Escape' && inspected !== null) {
      closeSheet();
      return;
    }
    if (event.key === 'Escape' && selected) {
      flyHome();
      renderAll();
    }
  });

  show();
  renderAll();

  addEventListener('resize', () => {
    measure();
    dirty = true;
  });

  // A pan or a zoom by hand leaves the region flown to: its row lets go.
  function leaveRegion() {
    if (selected === null) return;
    selected = null;
    renderAll();
  }

  const pointAt = (event) => {
    const rect = canvas.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };

  // A press only turns or moves the world once it has gone SLOP pixels from where it began; until then it may still
  // be a click.
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  canvas.addEventListener('pointerdown', (event) => {
    drag = {
      x: event.clientX, y: event.clientY, x0: event.clientX, y0: event.clientY, moved: false,
      pan: event.shiftKey || event.button === 2, button: event.button,
    };
    canvas.setPointerCapture?.(event.pointerId);
  });
  canvas.addEventListener('pointerup', (event) => {
    const press = drag;
    drag = null;
    pointer = event.pointerType === 'touch' ? null : pointAt(event);
    if (!press || press.button !== 0 || press.moved || !isClick([press.x0, press.y0], [event.clientX, event.clientY])) {
      // After a drag the note waits for the pointer to move again.
      if (press?.moved) quiet = true;
      return;
    }
    // A click: open the Object under it, or close the sheet on empty ground. While the camera still moves there is
    // nothing to pick from, and the click is let go.
    if (painter.version() < 0) return;
    const { x, y } = pointAt(event);
    const id = painter.pick(x, y);
    if (id !== null && objectsById.has(id)) openSheet(id);
    else closeSheet();
  });
  canvas.addEventListener('pointercancel', () => { drag = null; });
  canvas.addEventListener('pointerleave', () => {
    pointer = null;
    setHover(null);
  });
  canvas.addEventListener('pointermove', (event) => {
    if (!drag) {
      // Hover: only a mouse or a pen can hover.
      if (event.pointerType === 'touch') return;
      pointer = pointAt(event);
      quiet = false;
      updateHover();
      return;
    }
    if (!drag.moved) {
      if (isClick([drag.x0, drag.y0], [event.clientX, event.clientY], SLOP)) return;
      drag.moved = true;
      pointer = null;
      setHover(null);
    }
    const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
    drag.x = event.clientX;
    drag.y = event.clientY;
    if (drag.pan && lastView) {
      const [x0, z0] = groundAt(lastView, 0, 0);
      const [x1, z1] = groundAt(lastView, dx / lastView.ppu, dy / lastView.ppu);
      cameraRig.pan(x0 - x1, z0 - z1);
      leaveRegion();
    } else {
      cameraRig.orbit(dx, dy);
    }
    dirty = true;
  });
  canvas.addEventListener('wheel', (event) => {
    // The note waits until the pointer moves again: what is under it changes as the world zooms.
    quiet = true;
    setHover(null);
    const factor = cameraRig.zoomBy(Math.exp(-Math.max(-120, Math.min(120, event.deltaY)) * 0.0018));
    // Zoom toward the pointer: the ground point under it stays under it.
    if (lastView && factor !== 1) {
      const rect = canvas.getBoundingClientRect();
      const [gx, gz] = groundAt(lastView, (event.clientX - rect.left) / lastView.ppu, (event.clientY - rect.top) / lastView.ppu);
      const [tx, tz] = cameraRig.state().target;
      cameraRig.pan((gx - tx) * (1 - 1 / factor), (gz - tz) * (1 - 1 / factor));
    }
    leaveRegion();
    dirty = true;
    event.preventDefault();
  }, { passive: false });

  // The still world is painted on demand; only moving details, and a flight to a theme region, ask for a paint every
  // frame.
  let lastFrame = null;
  const loop = (timestamp) => {
    if (cameraRig.tick(timestamp)) dirty = true;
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
  $('status').hidden = false;
  $('foot').hidden = false;
  listInto($('problems'), [err.message]);
  console.error(err);
});
