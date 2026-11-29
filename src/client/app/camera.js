// The page camera: orbit state and framing. The zoom range scales with the framing distance,
// since the world's size depends on how many sessions there are.
import * as THREE from 'three';

// Returns { target, place, frame, orbit, zoom, setView }.
export function makeCameraRig(camera, { yaw = 0.35, pitch = 0.5, distance = 6.8, eyeHeight = 1.1 } = {}) {
  const target = new THREE.Vector3(0, eyeHeight, 0);
  let yawValue = yaw, pitchValue = pitch, dist = distance, minDist = 1, maxDist = 30;

  function place() {
    camera.position.set(
      target.x + Math.sin(yawValue) * Math.cos(pitchValue) * dist,
      target.y + Math.sin(pitchValue) * dist,
      target.z + Math.cos(yawValue) * Math.cos(pitchValue) * dist,
    );
    camera.lookAt(target);
  }

  // Distance that fits every corner of the ground in the current orbit direction, including perspective depth.
  function extentDistance({ minX, maxX, minZ, maxZ }) {
    const tanV = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
    const tanH = tanV * camera.aspect;
    place();
    const inverseRotation = camera.quaternion.clone().invert();
    const corners = [minX, maxX].flatMap((x) => [minZ, maxZ].map((z) => new THREE.Vector3(x, 0, z)));
    return Math.max(...corners.map((corner) => {
      corner.sub(target).applyQuaternion(inverseRotation);
      return corner.z + Math.max(Math.abs(corner.x) / tanH, Math.abs(corner.y) / tanV);
    })) * 1.15;
  }

  // Include the ground edges because they bound the visible Voronoi polygons.
  function frame(bounds) {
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
    place();
    return { centre, radius };
  }

  // Drag to rotate, in screen pixels.
  function orbit(dx, dy) {
    yawValue -= dx * 0.006;
    pitchValue = Math.min(1.3, Math.max(0.15, pitchValue + dy * 0.004));
    place();
  }

  // Wheel to zoom, by the wheel delta.
  function zoom(deltaY) {
    dist = Math.min(maxDist, Math.max(minDist, dist * Math.exp(deltaY * 0.001)));
    place();
  }

  // Changes the orbit and the lens. The next frame() fits the world to the new lens.
  function setView({ yaw: nextYaw = yawValue, pitch: nextPitch = pitchValue, fov = camera.fov } = {}) {
    yawValue = nextYaw;
    pitchValue = nextPitch;
    camera.fov = fov;
    camera.updateProjectionMatrix();
    place();
  }

  return { target, place, frame, orbit, zoom, setView };
}
