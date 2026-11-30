// The page camera: orbit, pan, zoom and the world framing. The drawing core turns it into a projection, so this
// module only keeps the angles, the zoom and the ground point the view is centred on.

const YAW0 = -35, PITCH0 = 33;
const MIN_ZOOM = 0.6, MAX_ZOOM = 12;
const MIN_PITCH = 12, MAX_PITCH = 74;

// Returns { frame, orbit, pan, flyTo, tick, zoomBy, setView, state }.
export function makeCameraRig({ yaw = YAW0, pitch = PITCH0 } = {}) {
  let yawValue = yaw, pitchValue = pitch, zoomValue = 1;
  let target = [0, 0], bounds = { minX: -1, maxX: 1, minZ: -1, maxZ: 1 };
  let flight = null;

  // The ground point and the frame the world is built around. The next paint fits the world to the new bounds.
  function frame(next) {
    bounds = next;
    flight = null;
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
    flight = null;
    target = [
      Math.max(bounds.minX, Math.min(bounds.maxX, target[0] + dx)),
      Math.max(bounds.minZ, Math.min(bounds.maxZ, target[1] + dz)),
    ];
  }

  // Glides the centre of the view to a ground point, and the zoom to zoom (default: kept), over duration
  // milliseconds (0 jumps). The zoom moves evenly in scale. The first tick sets the start. A pan or a zoom cancels it.
  function flyTo([x, z], { zoom = zoomValue, duration = 600 } = {}) {
    const to = [Math.max(bounds.minX, Math.min(bounds.maxX, x)), Math.max(bounds.minZ, Math.min(bounds.maxZ, z))];
    const toZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, zoom));
    if (duration <= 0) {
      target = to;
      zoomValue = toZoom;
      flight = null;
      return;
    }
    flight = { from: target, to, fromZoom: zoomValue, toZoom, start: null, duration };
  }

  // Moves an ongoing flight on to timestamp (milliseconds). Returns true while the view changes.
  function tick(now) {
    if (!flight) return false;
    if (flight.start === null) flight.start = now;
    const t = Math.min(1, (now - flight.start) / flight.duration);
    const e = t < 0.5 ? 4 * t * t * t : 1 - ((-2 * t + 2) ** 3) / 2;
    const { from, to, fromZoom, toZoom } = flight;
    target = [from[0] + (to[0] - from[0]) * e, from[1] + (to[1] - from[1]) * e];
    zoomValue = fromZoom * (toZoom / fromZoom) ** e;
    if (t >= 1) {
      target = to;
      zoomValue = toZoom;
      flight = null;
    }
    return true;
  }

  // Wheel or the zoom buttons, by a factor. Returns the factor actually applied.
  function zoomBy(factor) {
    flight = null;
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

  return { frame, orbit, pan, flyTo, tick, zoomBy, setView, state };
}
