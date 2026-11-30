// The page panel: the layer stack, the theme regions and the notes. Its frame is in index.html (#panel). The buttons
// are made once and then only updated, so keyboard focus survives every change.

const $ = (id) => document.getElementById(id);

export function listInto(el, items) {
  el.replaceChildren(...items.map((text) => {
    const li = document.createElement('li');
    li.textContent = text;
    return li;
  }));
}

// Problems are shown as one line per cause, with the number of sessions it affects. The layout has no placement
// failures any more: every Object is placed, so only the mapping errors are left.
export function describeProblems(warnings, records) {
  const lines = warnings.map((w) => `${w.source}: ${w.problem}`);
  const byCause = new Map();
  for (const r of records) {
    if (r.error) byCause.set(r.error, (byCause.get(r.error) ?? 0) + 1);
  }
  for (const [cause, count] of byCause) lines.push(`${count} session${count === 1 ? '' : 's'}: ${cause}`);
  return lines;
}

const GLYPHS = {
  pause: '<path d="M9 6.5v11M15 6.5v11"/>',
  play: '<path d="M8.5 6.2v11.6L18 12z"/>',
};
const glyph = (name) => `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${GLYPHS[name]}</svg>`;

function element(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}

// handlers: { onLayer(id), onTheme(label), onMotion() }. Returns update(state).
export function createPanel(handlers) {
  const layers = $('layers'), themes = $('themes'), motion = $('motion');
  let layerButtons = new Map(), themeButtons = new Map(), themeKey = null, motionShown = null;

  motion.addEventListener('click', () => handlers.onMotion());

  // The stack is listed top layer first, as it stands: the base at the bottom.
  function buildLayers(rows) {
    layerButtons = new Map();
    layers.replaceChildren(...[...rows].reverse().map((row) => {
      const li = element('li');
      const button = element('button', 'step');
      button.type = 'button';
      button.append(element('span', 'node'), element('span', 'step-name', row.name));
      button.addEventListener('click', () => handlers.onLayer(row.id));
      layerButtons.set(row.id, button);
      li.append(button);
      return li;
    }));
  }

  function buildThemes(rows) {
    themeButtons = new Map();
    themes.replaceChildren(...rows.map((row) => {
      const li = element('li');
      const button = element('button', 'region');
      button.type = 'button';
      const swatch = element('span', `swatch ${row.swatch.shape}`);
      swatch.style.setProperty('--swatch', row.swatch.colour);
      button.append(swatch, element('span', 'region-name', row.label), element('span', 'region-count', String(row.count)));
      button.title = row.label;
      button.addEventListener('click', () => handlers.onTheme(row.label));
      themeButtons.set(row.label, button);
      li.append(button);
      return li;
    }));
  }

  // state: { layers, themes, selected, sessions, motion: { shown, paused }, status, problems }
  return function update(state) {
    if (layerButtons.size !== state.layers.length) buildLayers(state.layers);
    for (const row of state.layers) {
      const button = layerButtons.get(row.id);
      button.setAttribute('aria-pressed', String(row.selected));
      button.classList.toggle('included', row.included);
      button.setAttribute('aria-label', row.selected ? `${row.name}, the top layer shown` : `Show up to ${row.name}`);
    }

    const key = state.themes.map((row) => `${row.label}\u0000${row.count}`).join('\u0001');
    if (key !== themeKey) {
      themeKey = key;
      buildThemes(state.themes);
    }
    for (const [label, button] of themeButtons) {
      const selected = label === state.selected;
      button.setAttribute('aria-pressed', String(selected));
      button.setAttribute('aria-label', selected ? `${label}: show the whole world` : `Fly to ${label}`);
    }
    $('tally').textContent = state.sessions ? `${state.sessions}` : '';
    $('tally').title = `${state.sessions} session${state.sessions === 1 ? '' : 's'}`;
    $('regions-sheet').hidden = state.themes.length === 0;

    const shown = `${state.motion.shown}:${state.motion.paused}`;
    if (shown !== motionShown) {
      motionShown = shown;
      motion.hidden = !state.motion.shown;
      const label = state.motion.paused ? 'Resume details' : 'Pause details';
      motion.innerHTML = glyph(state.motion.paused ? 'play' : 'pause');
      motion.title = label;
      motion.setAttribute('aria-label', label);
      motion.setAttribute('aria-pressed', String(state.motion.paused));
    }

    $('status').textContent = state.status;
    $('status').hidden = !state.status;
    listInto($('problems'), state.problems);
    $('foot').hidden = !state.status && state.problems.length === 0;
  };
}

// The css pixels each side of the canvas loses to the page controls. rects are the controls' client rectangles. Each
// is taken off the side that costs the least of the canvas, with a gap.
export function coveredInsets(rects, width, height, gap = 20) {
  const inset = { left: 0, top: 0, right: 0, bottom: 0 };
  for (const r of rects) {
    if (r.width === 0 || r.height === 0 || r.right <= 0 || r.bottom <= 0 || r.left >= width || r.top >= height) continue;
    const sides = [
      ['left', r.right, r.right * height],
      ['right', width - r.left, (width - r.left) * height],
      ['top', r.bottom, r.bottom * width],
      ['bottom', height - r.top, (height - r.top) * width],
    ];
    const [side, depth] = sides.reduce((best, next) => (next[2] < best[2] ? next : best));
    inset[side] = Math.max(inset[side], depth + gap);
  }
  return inset;
}
