// The world page: reads the session summaries and mapping file, shows the selected layers, and lists
// what could not be used. Read-only. It calls no AI model.
import * as THREE from 'three';
import { readWorldData } from './data/summaries.js';
import { makeRig } from './scene/rig.js';
import { METHOD_NAMES } from './layout/arrange.js';
import { DEFAULT_PLACEMENT, PLACEMENT_NAMES } from './layout/object-placement.js';
import { buildLayers, DEFAULT_LAYER_CHOICE, LAYER_CHOICES, visibleLayers } from './layers/stack.js';
import { drawLayer, usesPaperRig } from './render/layers.js';

const $ = (id) => document.getElementById(id);
const FOV = 26;      // degrees, vertical; as in the preview
const ATLAS_FOV = 18;
const BACKDROP = '#e8dcc4';
const ATLAS_TILE = 30; // backdrop repeat in CSS pixels
const START_METHOD = 'sampling';
const ATLAS_GRADE = {
  maxBlur: 0.75, hazeAmount: 0, chroma: 0,
  exposure: 0.94, tint: [0.985, 1, 1.025], contrast: 1.02, saturation: 0.92, greenDesat: 0.1,
  shadowLift: 0.015, falloff: 0.04, falloffTint: 0, vignette: 0.015,
  ao: 0.72, edgeLine: 0.4, edgeLineColor: '#a69e90', grain: 0.008,
};
const EYE_HEIGHT = 1.1;
const LAYER_NAMES = LAYER_CHOICES.map(({ value }) => value);
const LAYER_LABELS = Object.fromEntries(LAYER_CHOICES.map(({ value, label }) => [value, label]));

// The names shown in the switch. Method A (even circle) is reserved and not listed.
const METHOD_LABELS = {
  line: 'line',
  force: 'force-directed',
  'hash-slots': 'hashed slots',
  sampling: 'rejection sampling',
};

// The names shown in the Object placement switch.
const PLACEMENT_LABELS = {
  line: 'line (current default)',
  'lot-grid': 'lot grid',
  'object-force': 'force-directed',
  rejection: 'rejection sampling',
};

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const plainBackdrop = new THREE.Color(BACKDROP);
scene.background = plainBackdrop;
const camera = new THREE.PerspectiveCamera(FOV, innerWidth / innerHeight, 0.5, 200);

function makeAtlasBackdrop() {
  const tile = document.createElement('canvas');
  tile.width = tile.height = ATLAS_TILE;
  const ctx = tile.getContext('2d');
  ctx.fillStyle = '#fff8e2';
  ctx.fillRect(0, 0, ATLAS_TILE, ATLAS_TILE);
  ctx.fillStyle = '#d9d1b9';
  ctx.beginPath();
  ctx.arc(ATLAS_TILE / 2, ATLAS_TILE / 2, 1.05, 0, Math.PI * 2);
  ctx.fill();
  const backdrop = new THREE.CanvasTexture(tile);
  backdrop.colorSpace = THREE.SRGBColorSpace;
  backdrop.wrapS = backdrop.wrapT = THREE.RepeatWrapping;
  backdrop.repeat.set(innerWidth / ATLAS_TILE, innerHeight / ATLAS_TILE);
  return backdrop;
}

// Orbit state, as in the preview: drag to rotate, wheel to zoom. The zoom range scales with the framing distance,
// since the world's size depends on how many sessions there are.
const target = new THREE.Vector3(0, EYE_HEIGHT, 0);
let yaw = 0.35, pitch = 0.5, dist = 6.8, minDist = 1, maxDist = 30;
function placeCamera() {
  camera.position.set(
    target.x + Math.sin(yaw) * Math.cos(pitch) * dist,
    target.y + Math.sin(pitch) * dist,
    target.z + Math.cos(yaw) * Math.cos(pitch) * dist,
  );
  camera.lookAt(target);
}

// Distance that fits every corner of the ground in the current orbit direction, including perspective depth.
function extentDistance({ minX, maxX, minZ, maxZ }) {
  const tanV = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
  const tanH = tanV * camera.aspect;
  placeCamera();
  const inverseRotation = camera.quaternion.clone().invert();
  const corners = [minX, maxX].flatMap((x) => [minZ, maxZ].map((z) => new THREE.Vector3(x, 0, z)));
  return Math.max(...corners.map((corner) => {
    corner.sub(target).applyQuaternion(inverseRotation);
    return corner.z + Math.max(Math.abs(corner.x) / tanH, Math.abs(corner.y) / tanV);
  })) * 1.15;
}

// Include the ground edges because they bound the visible Voronoi polygons.
function frameWorld(bounds) {
  const centre = new THREE.Vector3((bounds.minX + bounds.maxX) / 2, 0, (bounds.minZ + bounds.maxZ) / 2);
  const radius = Math.max(bounds.maxX - bounds.minX, bounds.maxZ - bounds.minZ) / 2;
  target.copy(centre);
  dist = extentDistance(bounds);
  minDist = dist / 4;
  maxDist = dist * 3;
  // The lens reads the camera's depth range when it is made, so it is set first.
  camera.near = dist * 0.02;
  camera.far = dist * 8;
  camera.updateProjectionMatrix();
  placeCamera();
  return { centre, radius };
}

function listInto(el, items) {
  el.replaceChildren(...items.map((text) => {
    const li = document.createElement('li');
    li.textContent = text;
    return li;
  }));
}

// Problems are shown as one line per cause, with the number of sessions it affects.
function describeProblems(warnings, records) {
  const lines = warnings.map((w) => `${w.source}: ${w.problem}`);
  const byCause = new Map();
  for (const r of records) {
    for (const cause of [r.error, r.problem]) {
      if (cause) byCause.set(cause, (byCause.get(cause) ?? 0) + 1);
    }
  }
  for (const [cause, count] of byCause) lines.push(`${count} session${count === 1 ? '' : 's'}: ${cause}`);
  return lines;
}

// Printed faces own textures; the sheets and their normal maps belong to the rig.
function disposeWorld(group, paper) {
  const sharedTextures = new Set([paper.map, paper.normalMap]);
  const geometries = new Set(), materials = new Set(), textures = new Set();
  group.traverse((node) => {
    if (node.isInstancedMesh) node.dispose();
    if (node.geometry) geometries.add(node.geometry);
    if (Array.isArray(node.material)) node.material.forEach((material) => materials.add(material));
    else if (node.material) materials.add(node.material);
  });
  for (const material of materials) {
    for (const value of Object.values(material)) {
      if (value?.isTexture && !sharedTextures.has(value)) textures.add(value);
    }
    material.dispose();
  }
  for (const texture of textures) texture.dispose();
  for (const geometry of geometries) geometry.dispose();
}

// A switch at the foot of the panel. names are the method names; labels maps them to the text shown.
function addSwitch(text, names, labels, initial, onChange) {
  const label = document.createElement('label');
  label.textContent = `${text} `;
  const select = document.createElement('select');
  for (const name of names) {
    const option = document.createElement('option');
    option.value = name;
    option.textContent = labels[name] ?? name;
    select.append(option);
  }
  select.value = initial;
  select.addEventListener('change', () => onChange(select.value));
  label.append(select);
  $('panel').append(label);
}

async function main() {
  const { summaries, mapping, warnings } = await readWorldData();
  const rig = makeRig(renderer, scene, camera);
  const originalGrade = Object.fromEntries(Object.keys(ATLAS_GRADE).map((key) => [key, rig.post.o[key]]));
  let world = null, atlasBackdrop = null;
  let paperView = false, atlasView = false;
  const animations = [];
  let detailSeconds = 0, lastFrame = null, paused = false;
  const motionPreference = matchMedia('(prefers-reduced-motion: reduce)');
  const motionButton = document.createElement('button');
  motionButton.type = 'button';
  function updateMotionButton() {
    motionButton.hidden = animations.length === 0 || motionPreference.matches;
    motionButton.textContent = paused ? 'Resume details' : 'Pause details';
  }
  motionButton.addEventListener('click', () => {
    paused = !paused;
    lastFrame = null;
    updateMotionButton();
  });
  motionPreference.addEventListener('change', () => {
    lastFrame = null;
    updateMotionButton();
  });

  function setAtlasView(enabled) {
    if (atlasView === enabled) return;
    atlasView = enabled;
    yaw = enabled ? 0.25 : 0.35;
    pitch = enabled ? 0.94 : 0.5;
    camera.fov = enabled ? ATLAS_FOV : FOV;
    if (enabled) atlasBackdrop ??= makeAtlasBackdrop();
    scene.background = enabled ? atlasBackdrop : plainBackdrop;
    scene.backgroundIntensity = enabled ? 1.45 : 1; // counter the paper grade's highlight roll-off
    Object.assign(rig.post.o, enabled ? ATLAS_GRADE : originalGrade);
    rig.post.apply();
  }

  // Rebuild the selected view with the same summaries, replacing the one on the page.
  let current = { method: START_METHOD, placement: DEFAULT_PLACEMENT, view: DEFAULT_LAYER_CHOICE };
  function show({ method = current.method, placement = current.placement, view = current.view } = {}) {
    current = { method, placement, view };
    animations.length = 0;
    detailSeconds = 0;
    lastFrame = null;
    if (world) {
      scene.remove(world);
      disposeWorld(world, rig.paper);
      world = null;
    }

    paperView = false;
    setAtlasView(summaries.length > 0 && view === 'up-to:details');
    let records = [], placed = 0;
    if (summaries.length) {
      const results = buildLayers(view, summaries, mapping, method, placement);
      const visible = visibleLayers(view);
      paperView = usesPaperRig(visible);
      records = results.base.points;
      placed = records.filter(({ x }) => x !== null).length;
      const { centre, radius } = frameWorld(results.base.bounds);
      rig.frame(centre, radius);
      world = new THREE.Group();
      const context = { results, visible, registerAnimation: (animate) => animations.push(animate) };
      for (const id of visible) world.add(drawLayer(id, results[id], rig, context));
    }
    if (world) scene.add(world);
    updateMotionButton();

    const unplaced = records.length - placed;
    $('status').textContent = records.length === 0
      ? 'No sessions yet: the summaries folder is empty.'
      : `${records.length} session${records.length === 1 ? '' : 's'}${unplaced ? `, ${unplaced} not placed` : ''}`;
    listInto($('problems'), describeProblems(warnings, records));
  }

  show();
  addSwitch('Layers', LAYER_NAMES, LAYER_LABELS, DEFAULT_LAYER_CHOICE, (view) => show({ view }));
  addSwitch('Region arrangement', METHOD_NAMES, METHOD_LABELS, START_METHOD, (method) => show({ method }));
  addSwitch('Object placement', PLACEMENT_NAMES, PLACEMENT_LABELS, DEFAULT_PLACEMENT, (placement) => show({ placement }));
  $('panel').append(motionButton);

  addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    atlasBackdrop?.repeat.set(innerWidth / ATLAS_TILE, innerHeight / ATLAS_TILE);
    renderer.setSize(innerWidth, innerHeight);
    rig.setSize(innerWidth, innerHeight);
  });
  let drag = null;
  renderer.domElement.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, yaw, pitch }; });
  addEventListener('pointerup', () => { drag = null; });
  addEventListener('pointermove', (e) => {
    if (!drag) return;
    yaw = drag.yaw - (e.clientX - drag.x) * 0.006;
    pitch = Math.min(1.3, Math.max(0.15, drag.pitch + (e.clientY - drag.y) * 0.004));
    placeCamera();
  });
  renderer.domElement.addEventListener('wheel', (e) => {
    dist = Math.min(maxDist, Math.max(minDist, dist * Math.exp(e.deltaY * 0.001)));
    placeCamera();
    e.preventDefault();
  }, { passive: false });
  renderer.setAnimationLoop((timestamp) => {
    if (animations.length && !paused && !motionPreference.matches) {
      if (lastFrame !== null) {
        // Do not fast-forward the details when returning to a suspended tab.
        detailSeconds += Math.min(timestamp - lastFrame, 100) / 1000;
        for (let i = 0; i < animations.length; i++) animations[i](detailSeconds);
      }
      lastFrame = timestamp;
    }
    if (paperView) rig.render();
    else renderer.render(scene, camera);
  });
}

main().catch((err) => {
  $('status').textContent = 'The world could not be loaded.';
  listInto($('problems'), [err.message]);
  console.error(err);
});
