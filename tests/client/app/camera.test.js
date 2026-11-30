import { describe, expect, it } from 'vitest';
import { makeCameraRig } from '../../../src/client/app/camera.js';

const bounds = { minX: -10, maxX: 10, minZ: -10, maxZ: 10 };

describe('camera flight', () => {
  it('glides the centre to the point over the duration, and reports the change until it lands', () => {
    const rig = makeCameraRig({});
    rig.frame(bounds);
    rig.flyTo([4, -2], { duration: 600 });
    expect(rig.tick(1000)).toBe(true);
    expect(rig.state().target).toEqual([0, 0]);
    expect(rig.tick(1300)).toBe(true);
    const mid = rig.state().target;
    expect(mid[0]).toBeCloseTo(2, 5);
    expect(mid[1]).toBeCloseTo(-1, 5);
    expect(rig.tick(1600)).toBe(true);
    expect(rig.state().target).toEqual([4, -2]);
    expect(rig.tick(1700)).toBe(false);
  });

  it('jumps at once when the duration is zero', () => {
    const rig = makeCameraRig({});
    rig.frame(bounds);
    rig.flyTo([3, 5], { duration: 0 });
    expect(rig.state().target).toEqual([3, 5]);
    expect(rig.tick(10)).toBe(false);
  });

  it('keeps the destination inside the world', () => {
    const rig = makeCameraRig({});
    rig.frame(bounds);
    rig.flyTo([99, -99], { duration: 0 });
    expect(rig.state().target).toEqual([10, -10]);
  });

  it('is cancelled by a pan', () => {
    const rig = makeCameraRig({});
    rig.frame(bounds);
    rig.flyTo([8, 8], { duration: 600 });
    rig.pan(0, 0);
    expect(rig.tick(500)).toBe(false);
  });
});

describe('camera flight with zoom', () => {
  it('moves the zoom evenly in scale and lands on it', () => {
    const rig = makeCameraRig({});
    rig.frame(bounds);
    rig.flyTo([0, 0], { zoom: 4, duration: 600 });
    rig.tick(0);
    rig.tick(300);
    expect(rig.state().zoom).toBeCloseTo(2, 5);
    rig.tick(600);
    expect(rig.state().zoom).toBe(4);
  });

  it('is cancelled by a zoom', () => {
    const rig = makeCameraRig({});
    rig.frame(bounds);
    rig.flyTo([5, 5], { zoom: 3, duration: 600 });
    rig.zoomBy(1.1);
    expect(rig.tick(100)).toBe(false);
  });
});
