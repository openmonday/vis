// The papercraft day rig (references/look.md), taken from the reviewed preview (.context/preview/main.js).
// The values are the preview's. frame() is new: it places the key and fill lights and fits the key's shadow box and
// the lens focus to the whole world. The preview needed none of this for one Object.
import * as THREE from 'three';
import {
  enableSoftShadows, fitShadow, paperLights, paperTextures, PAPER_LIGHT, PaperPost, setPrintScale,
} from '../paper/paperkit-3d.js';

const LIGHT = {
  target: new THREE.Vector3(0, 0, 0), keyDir: [-0.8, 0.95, 0.55], key: '#ffdcb2', keyIntensity: 3.0,
  fill: '#f2dcc2', fillIntensity: 0.8, fillDir: [0.45, 0.5, 1.0], sky: '#fff0da', ground: '#b39a78', skyIntensity: 0.42,
  shadowExtent: 8, distance: 40, mapSize: 2048, leak: '#a0602c', softness: 0.26, maxPenumbra: 1.4,
};

// renderer, scene and camera are the page's own. Returns { paper, lights, post, render, setSize, frame }.
export function makeRig(renderer, scene, camera) {
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.BasicShadowMap;
  setPrintScale(1);
  const paper = paperTextures(renderer, {
    color: '#f6efe2', seed: 4, unitsPerTile: 5, fibres: 1, mottle: 0.04, normalStrength: 1.1,
  });
  const lights = paperLights(scene, LIGHT);
  PAPER_LIGHT.leak.value.set(LIGHT.leak);
  enableSoftShadows(lights.key, { softness: LIGHT.softness, maxPenumbra: LIGHT.maxPenumbra });
  const post = new PaperPost(renderer, scene, camera, {
    haze: '#d8bf8e', hazeStart: 34, hazeEnd: 95, hazeAmount: 0.3, focusBand: 0.3, ramp: 0.3, maxBlur: 10,
    tint: [1.03, 0.985, 0.98], saturation: 0.96, greenDesat: 0.3, exposure: 0.82, contrast: 1.18, vignette: 0.03,
  });
  const keyDir = new THREE.Vector3(...LIGHT.keyDir).normalize();
  const fillDir = new THREE.Vector3(...LIGHT.fillDir).normalize();

  return {
    paper,
    lights,
    post,
    render() {
      post.render(0);
    },
    setSize(width, height) {
      post.setSize(width, height);
    },
    // centre: the point the world is built around. radius: how far the Objects and ground reach from it.
    frame(centre, radius) {
      const distance = Math.max(LIGHT.distance, radius * 2);
      const extent = Math.max(LIGHT.shadowExtent, radius);
      const cam = lights.key.shadow.camera;
      cam.left = -extent; cam.right = extent; cam.top = extent; cam.bottom = -extent;
      cam.near = distance * 0.4; cam.far = distance * 1.6;
      cam.updateProjectionMatrix();
      // fitShadow keeps each light's offset from its target, so the targets move first.
      lights.key.target.position.copy(centre);
      lights.fill.target.position.copy(centre);
      lights.key.position.copy(centre).addScaledVector(keyDir, distance);
      lights.fill.position.copy(centre).addScaledVector(fillDir, distance);
      post.focus.copy(centre);
      fitShadow(lights, centre);
    },
  };
}
