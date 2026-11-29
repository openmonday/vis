// The world page: reads the session summaries and mapping file, shows the selected layers, and lists
// what could not be used. Read-only. It calls no AI model.
import * as THREE from 'three';
import { makeCameraRig } from './app/camera.js';
import { addSwitch, describeProblems, listInto } from './app/hud.js';
import { readWorldData } from './data/read.js';
import { drawLayer, usesPaperRig } from './layers/dispatch.js';
import { makeRig } from './render/rig.js';
import { buildLayers, DEFAULT_LAYER_CHOICE, LAYER_CHOICES, visibleLayers } from './layers/index.js';
import { DEFAULT_PLACEMENT, PLACEMENT_NAMES } from './layers/base/placement/index.js';
import { METHOD_NAMES } from './layers/base/region/index.js';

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
const cameraRig = makeCameraRig(camera, { yaw: 0.35, pitch: 0.5, distance: 6.8, eyeHeight: EYE_HEIGHT });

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
    cameraRig.setView({
      yaw: enabled ? 0.25 : 0.35,
      pitch: enabled ? 0.94 : 0.5,
      fov: enabled ? ATLAS_FOV : FOV,
    });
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
      const { centre, radius } = cameraRig.frame(results.base.bounds);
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
  renderer.domElement.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY }; });
  addEventListener('pointerup', () => { drag = null; });
  addEventListener('pointermove', (e) => {
    if (!drag) return;
    cameraRig.orbit(e.clientX - drag.x, e.clientY - drag.y);
    drag.x = e.clientX;
    drag.y = e.clientY;
  });
  renderer.domElement.addEventListener('wheel', (e) => {
    cameraRig.zoom(e.deltaY);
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
