// The page camera: orbit, zoom and the world framing. The drawing core turns it into a projection, so this
// module only keeps the angles, the zoom and the ground point the view turns about.

const YAW0 = -35, PITCH0 = 33;
const MIN_ZOOM = 0.6, MAX_ZOOM = 8;

// Returns { frame, orbit, zoomBy, setView, state }.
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
    pitchValue = Math.max(12, Math.min(74, pitchValue + dy * 0.22));
  }

  // Wheel or the zoom buttons, by a factor.
  function zoomBy(factor) {
    zoomValue = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, zoomValue * factor));
  }

  function setView({ yaw: nextYaw = yawValue, pitch: nextPitch = pitchValue, zoom = zoomValue } = {}) {
    yawValue = nextYaw;
    pitchValue = Math.max(12, Math.min(74, nextPitch));
    zoomValue = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, zoom));
  }

  const state = () => ({ yaw: yawValue, pitch: pitchValue, zoom: zoomValue, target, bounds });

  return { frame, orbit, zoomBy, setView, state };
}
