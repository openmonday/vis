// The names of the theme regions, written over the world: one label at the middle of each region, above its tallest
// Object, placed again after each paint so it follows the camera. The labels take no pointer events, so the Objects
// under them can still be hovered and opened. Session text is set as text only.
import { project } from '../render/ink.js';

// The screen point of each label, in css pixels: [{ label, x, y }]. view: the projection of the last paint.
export function labelPoints(view, regions) {
  return regions.map(({ label, x, z, top = 0 }) => {
    const [X, Y] = project(view.rows, x, z, top + 0.35).map((v) => v * view.ppu);
    return { label, x: X, y: Y };
  });
}

// container: an element over the canvas. Returns { set(regions), place(view) }.
export function createRegionLabels(container) {
  let items = new Map();

  // regions: [{ label, count, colour, x, z, top }].
  function set(regions) {
    items = new Map();
    container.replaceChildren(...regions.map((region) => {
      const tag = document.createElement('div');
      tag.className = 'region-label';
      const dot = document.createElement('span');
      dot.className = 'dot';
      dot.style.background = region.colour;
      const name = document.createElement('span');
      name.textContent = region.label;
      const count = document.createElement('span');
      count.className = 'count';
      count.textContent = String(region.count);
      tag.append(dot, name, count);
      items.set(region.label, { tag, region });
      return tag;
    }));
  }

  function place(view) {
    if (!view) return;
    for (const { label, x, y } of labelPoints(view, [...items.values()].map(({ region }) => region))) {
      items.get(label).tag.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px) translate(-50%, -100%)`;
    }
  }

  return { set, place, show: (on) => { container.hidden = !on; } };
}
