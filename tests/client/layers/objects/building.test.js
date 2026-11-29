import { describe, expect, it } from 'vitest';
import { buildingMarkup, frameOf } from '../../../../src/client/layers/objects/style/ink/building.js';
import { buildingPalette } from '../../../../src/client/layers/objects/style/ink/palette.js';
import { outlineRing } from '../../../../src/client/world/outline.js';
import { themeStyle } from '../../../../src/client/world/style.js';
import { setViewport } from '../../../../src/client/app/projection.js';

const bounds = { minX: -8, maxX: 8, minZ: -8, maxZ: 8 };
setViewport({ width: 1200, height: 800, dpr: 2, yaw: -35, pitch: 33, target: [0, 0], bounds, zoom: 4 });

const base = { ring: outlineRing('rect', 1.2, 0.9, 0), wallH: 1.4, roofH: 0.2, seed: 0, roof: 'flat', cols: 2 };
const draw = (over = {}) => {
  const P = buildingPalette(themeStyle('Tooling'), 0.5, 7);
  return buildingMarkup({ ...base, P, frame: frameOf({ x: 0, z: 0, turn: 0 }), use: 'home', toRoad: null, ...over });
};

describe('frameOf', () => {
  it('turns local points about the building position and keeps heights', () => {
    const { W } = frameOf({ x: 2, z: 3, turn: Math.PI / 2 });
    const [x, z, h] = W([1, 0, 0.5]);
    expect(x).toBeCloseTo(2);
    expect(z).toBeCloseTo(4);
    expect(h).toBe(0.5);
  });
});

describe('buildingMarkup', () => {
  it('draws a shopfront only for a use with one, on the front that faces the road', () => {
    const home = draw({ use: 'home', toRoad: { x: 0, z: -1 } });
    const shop = draw({ use: 'shop', toRoad: { x: 0, z: -1 } });
    // A shopfront replaces the ground-floor windows with glazing and an awning, so the markup changes.
    expect(shop).not.toEqual(home);
    expect(draw({ use: 'shop', toRoad: { x: 0, z: -1 } })).toEqual(shop);
    expect(draw({ use: 'office', toRoad: { x: 0, z: -1 } })).toEqual(home);
  });

  it('draws an L-shaped plan with a flat roof and a notched plan too', () => {
    const L = draw({ ring: outlineRing('L', 1.2, 0.9, 0), roof: 'flat' });
    const notch = draw({ ring: outlineRing('notch', 1.2, 0.9, 1), roof: 'flat' });
    expect(L).toMatch(/<path d="M/);
    expect(notch).toMatch(/<path d="M/);
  });

  it('turns with the frame: the same building drawn at a turn gives different markup', () => {
    const P = buildingPalette(themeStyle('Tooling'), 0.5, 7);
    const at = (turn) => buildingMarkup({ ...base, P, frame: frameOf({ x: 0, z: 0, turn }), use: 'home', toRoad: null });
    expect(at(0.6)).not.toEqual(at(0));
  });
});

describe('textures and the shop name', () => {
  it('lays a roof texture on the gabled roof, and a sign name on a shopfront', () => {
    const plain = draw({ use: 'shop', toRoad: { x: 0, z: -1 }, roof: 'gabled', wallH: 1.0, roofH: 0.5, roofTex: 'kawara' });
    expect(plain).toMatch(/<sheet name="kawara"/);
    const named = draw({ use: 'shop', toRoad: { x: 0, z: -1 }, roof: 'gabled', wallH: 1.0, roofH: 0.5, roofTex: 'slate', name: 'Tea House' });
    expect(named).toMatch(/<sheet name="slate"/);
    expect(named).toMatch(/<label text="Tea%20House"/);
  });

  it('paints no name on a home, and none when the name is missing', () => {
    expect(draw({ use: 'home', toRoad: { x: 0, z: -1 }, name: 'Tea House' })).not.toMatch(/<label/);
    expect(draw({ use: 'shop', toRoad: { x: 0, z: -1 }, name: null })).not.toMatch(/<label/);
  });
});
