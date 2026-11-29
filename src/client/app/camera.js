// The page camera: orbit, pan, zoom and the world framing. The drawing core turns it into a projection, so this
// module only keeps the angles, the zoom and the ground point the view is centred on.

const YAW0 = -35, PITCH0 = 33;
const MIN_ZOOM = 0.6, MAX_ZOOM = 12;
const MIN_PITCH = 12, MAX_PITCH = 74;

// Returns { frame, orbit, pan, zoomBy, setView, state }.
export function makeCameraRig({ yaw = YAW0, pitch = PITCH0 } = {}) {
  let yawValue = yaw, pitchValue = pitch, zoomValue = 1;
  let target = [0, 0], bounds = { minX: -1, maxX: 1, minZ: -1, maxZ: 1 };

  // The ground point and the frame the world is built around. The next paint fits the world to the new bounds.
  function frame(next) {
    bounds = next;
    target = [(next.minX + next.maxX) / 2, (next.minZ + next.maxZ) / 2];
    zoomValue = 1;
    return target;
  }

  // Drag to turn, in screen pixels.
  function orbit(dx, dy) {
    yawValue = ((yawValue - dx * 0.36) + 180) % 360 - 180;
    pitchValue = Math.max(MIN_PITCH, Math.min(MAX_PITCH, pitchValue + dy * 0.22));
  }

  // Moves the centre of the view over the ground by (dx, dz) world units, kept over the world.
  function pan(dx, dz) {
    target = [
      Math.max(bounds.minX, Math.min(bounds.maxX, target[0] + dx)),
      Math.max(bounds.minZ, Math.min(bounds.maxZ, target[1] + dz)),
    ];
  }

  // Wheel or the zoom buttons, by a factor. Returns the factor actually applied.
  function zoomBy(factor) {
    const before = zoomValue;
    zoomValue = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, zoomValue * factor));
    return zoomValue / before;
  }

  function setView({ yaw: nextYaw = yawValue, pitch: nextPitch = pitchValue, zoom = zoomValue } = {}) {
    yawValue = nextYaw;
    pitchValue = Math.max(MIN_PITCH, Math.min(MAX_PITCH, nextPitch));
    zoomValue = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, zoom));
  }

  const state = () => ({ yaw: yawValue, pitch: pitchValue, zoom: zoomValue, target, bounds });

  return { frame, orbit, pan, zoomBy, setView, state };
}
