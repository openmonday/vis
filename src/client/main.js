// The world page: reads the session summaries and the mapping file, draws one Object per session on a printed
// ground, and lists what could not be used. Read-only. It calls no AI model.
// The panel has a switch for the theme region arrangement method (layout/arrange.js). Switching rebuilds the world
// from the same summaries.
import * as THREE from 'three';
import { readWorldData } from './data/summaries.js';
import { buildWorld, describeWorld, groundBounds } from './world.js';
import { makeRig } from './scene/rig.js';
import { DEFAULT_METHOD, METHOD_NAMES } from './layout/arrange.js';

const $ = (id) => document.getElementById(id);
const FOV = 26;      // degrees, vertical; as in the preview
const EYE_HEIGHT = 1.1;
const PAD = 2;       // world units around the Objects when the camera first frames them

// The names shown in the switch. Method A (even circle) is reserved and not listed.
const METHOD_LABELS = {
  line: 'line (current default)',
  force: 'force-directed',
  'hash-slots': 'hashed slots',
  sampling: 'rejection sampling',
};

const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color('#e8dcc4');
const camera = new THREE.PerspectiveCamera(FOV, innerWidth / innerHeight, 0.5, 200);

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

// The distance at which a box of the given half-sizes (width and height, in world units) fits in the view.
function framingDistance(halfWidth, halfHeight) {
  const tanV = Math.tan(THREE.MathUtils.degToRad(FOV) / 2);
  const tanH = tanV * camera.aspect;
  return Math.max(halfWidth / tanH, halfHeight / tanV) * 1.2;
}

// Frames the records: sets the orbit target and distance and the camera's depth range. Returns the centre and the
// radius of the world, for the rig's lights and shadow.
function frameWorld(records) {
  // The ground reaches past the Objects by its margin. The camera frames the Objects themselves, so the ground's
  // edges fall outside the first view.
  const bounds = groundBounds(records);
  const centre = new THREE.Vector3((bounds.minX + bounds.maxX) / 2, 0, (bounds.minZ + bounds.maxZ) / 2);
  const radius = Math.max(bounds.maxX - bounds.minX, bounds.maxZ - bounds.minZ) / 2;
  const xs = records.map((r) => r.position.x);
  const halfWidth = xs.length ? (Math.max(...xs) - Math.min(...xs)) / 2 + PAD : PAD;
  const tallest = records.reduce((h, r) => Math.max(h, r.height), 0);
  target.set(centre.x, EYE_HEIGHT, centre.z);
  dist = framingDistance(halfWidth, tallest / 2 + PAD);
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
  const byError = new Map();
  for (const r of records) {
    if (!r.error) continue;
    byError.set(r.error, (byError.get(r.error) ?? 0) + 1);
  }
  for (const [error, count] of byError) lines.push(`${count} session${count === 1 ? '' : 's'}: ${error}`);
  return lines;
}

// Frees the geometry and materials of a built world. Textures belong to the rig and are kept.
function disposeWorld(group) {
  group.traverse((node) => {
    node.geometry?.dispose();
    if (Array.isArray(node.material)) node.material.forEach((m) => m.dispose());
    else node.material?.dispose();
  });
}

// The method switch sits at the foot of the panel. The names are the methods in arrange.js.
function addMethodSwitch(initial, onChange) {
  const label = document.createElement('label');
  label.textContent = 'Region arrangement ';
  const select = document.createElement('select');
  for (const name of METHOD_NAMES) {
    const option = document.createElement('option');
    option.value = name;
    option.textContent = METHOD_LABELS[name] ?? name;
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
  let world = null;

  // Builds the world for one arrangement method, replacing the one on the page.
  function show(method) {
    const records = describeWorld(summaries, mapping, method);
    const { centre, radius } = frameWorld(records);
    rig.frame(centre, radius);
    if (world) {
      scene.remove(world);
      disposeWorld(world);
    }
    world = buildWorld(records, rig);
    scene.add(world);

    $('status').textContent = records.length === 0
      ? 'No sessions yet: the summaries folder is empty.'
      : `${records.length} session${records.length === 1 ? '' : 's'}`;
    listInto($('problems'), describeProblems(warnings, records));
  }

  show(DEFAULT_METHOD);
  addMethodSwitch(DEFAULT_METHOD, show);

  addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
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
  renderer.setAnimationLoop(() => rig.render());
}

main().catch((err) => {
  $('status').textContent = 'The world could not be loaded.';
  listInto($('problems'), [err.message]);
  console.error(err);
});
