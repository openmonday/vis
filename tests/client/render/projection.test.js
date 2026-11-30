import { describe, expect, it } from 'vitest';
import { P, setViewport } from '../../../src/client/render/projection.js';

const bounds = { minX: -10, maxX: 10, minZ: -10, maxZ: 10 };
const camera = { width: 1000, height: 600, dpr: 1, yaw: -35, pitch: 33, target: [0, 0], bounds };

describe('setViewport inset', () => {
  it('centres the target in the part of the canvas the controls leave free', () => {
    const { ppu, focus } = setViewport({ ...camera, inset: { left: 300, top: 0, right: 0, bottom: 0 } });
    const [x, y] = P(0, 0, 0);
    expect(focus).toEqual([650, 300]);
    expect(x * ppu).toBeCloseTo(650, 6);
    expect(y * ppu).toBeCloseTo(300, 6);
  });

  it('fits the world to the free part only', () => {
    const whole = setViewport(camera).ppu;
    const beside = setViewport({ ...camera, inset: { left: 500, top: 0, right: 0, bottom: 0 } }).ppu;
    expect(beside).toBeLessThan(whole);
  });
});
