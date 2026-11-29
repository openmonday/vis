import { describe, expect, it } from 'vitest';
import {
  bayEdges, buildingMarkup, facadeFor, frameOf, insideRing, roofKind, unitHash, wingsOf,
} from '../../../../src/client/layers/objects/style/ink/building.js';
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

  it('draws an L-shaped plan and a notched plan with a flat roof or one pitched roof per wing', () => {
    const L = draw({ ring: outlineRing('L', 1.2, 0.9, 0), roof: 'flat' });
    const notch = draw({ ring: outlineRing('notch', 1.2, 0.9, 1), roof: 'flat' });
    expect(L).toMatch(/<path d="M/);
    expect(notch).toMatch(/<path d="M/);
    const wings = draw({ ring: outlineRing('L', 1.2, 0.9, 0), roof: 'wings', wallH: 1.4, roofH: 0.4 });
    expect(wings).not.toEqual(L);
    expect(draw({ ring: outlineRing('notch', 1.2, 0.9, 1), roof: 'wings', wallH: 1.4, roofH: 0.4 })).toMatch(/<path d="M/);
  });

  it('draws a hipped roof on a rectangle, which differs from the gabled one', () => {
    const gabled = draw({ roof: 'gabled', wallH: 1.0, roofH: 0.5 });
    const hipped = draw({ roof: 'hipped', wallH: 1.0, roofH: 0.5 });
    expect(hipped).not.toEqual(gabled);
    expect(hipped).toMatch(/<path d="M/);
  });

  it('draws the facade features on a wide wall, and none on a narrow one', () => {
    const seed = [...Array(64).keys()].find((s) => { const f = facadeFor(s); return f.cornice && f.pilasters && f.shutters && f.balcony; });
    const wide = { ring: outlineRing('rect', 3.0, 2.4, seed), wallH: 2.0, roofH: 0.4, seed, cols: 3, roof: 'gabled' };
    const plain = { ...wide, seed: [...Array(64).keys()].find((s) => { const f = facadeFor(s); return !f.cornice && !f.pilasters && !f.shutters && !f.balcony; }) };
    expect(draw({ ...wide, use: 'home', toRoad: null })).not.toEqual(draw({ ...plain, use: 'home', toRoad: null }));
    const narrow = draw({ ...wide, ring: outlineRing('rect', 0.5, 0.4, seed), wallH: 1.0 });
    expect(narrow).toMatch(/<path d="M/);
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

describe('roof and facade helpers', () => {
  it('chooses a roof kind by seed: a rectangle is flat, gabled or hipped, an L or a notch is flat or wings', () => {
    const rect = outlineRing('rect', 1, 1, 0), L = outlineRing('L', 1, 1, 0);
    const seen = new Set(), seenL = new Set();
    for (let s = 0; s < 200; s++) { seen.add(roofKind(rect, s)); seenL.add(roofKind(L, s)); }
    expect([...seen].sort()).toEqual(['flat', 'gabled', 'hipped']);
    expect([...seenL].sort()).toEqual(['flat', 'wings']);
    expect(roofKind(rect, 42)).toBe(roofKind(rect, 42));
  });

  it('gives each facade feature to some buildings and not others, deterministically', () => {
    const counts = { cornice: 0, pilasters: 0, shutters: 0, balcony: 0 };
    for (let s = 0; s < 400; s++) for (const k of Object.keys(counts)) counts[k] += facadeFor(s)[k] ? 1 : 0;
    for (const k of Object.keys(counts)) {
      expect(counts[k]).toBeGreaterThan(40);
      expect(counts[k]).toBeLessThan(360);
    }
    expect(facadeFor(9)).toEqual(facadeFor(9));
    expect(unitHash(3, 1)).toBeGreaterThanOrEqual(0);
    expect(unitHash(3, 1)).toBeLessThan(1);
  });

  it('spaces the bays across the wall without loss, and varies them a little', () => {
    const e = bayEdges(3, 4, 11);
    expect(e[0]).toBe(0);
    expect(e.at(-1)).toBeCloseTo(3);
    for (let i = 0; i < 4; i++) expect(e[i + 1]).toBeGreaterThan(e[i]);
    const widths = e.slice(1).map((v, i) => v - e[i]);
    expect(Math.max(...widths) / Math.min(...widths)).toBeLessThan(1.3);
    expect(bayEdges(3, 1, 11)).toEqual([0, 3]);
  });

  it('splits an L and a notch into wings that cover the plan exactly', () => {
    const area = (ring) => Math.abs(ring.reduce((s, p, i) => {
      const q = ring[(i + 1) % ring.length];
      return s + p[0] * q[1] - q[0] * p[1];
    }, 0)) / 2;
    for (const [kind, n] of [['L', 2], ['notch', 3]]) {
      const ring = outlineRing(kind, 1.2, 0.9, 0);
      const wings = wingsOf(ring);
      expect(wings).toHaveLength(n);
      const total = wings.reduce((s, w) => s + (w.x1 - w.x0) * (w.y1 - w.y0), 0);
      expect(total).toBeCloseTo(area(ring), 9);
    }
    expect(wingsOf(outlineRing('rect', 1, 1, 0))).toHaveLength(1);
  });

  it('tells inside from outside a ring', () => {
    const L = outlineRing('L', 2, 2, 0);
    expect(insideRing(L, [0.5, -0.5])).toBe(true); // the bottom arm
    expect(insideRing(L, [-0.5, 0.5])).toBe(true); // the left arm
    expect(insideRing(L, [0.5, 0.5])).toBe(false); // the quarter the L cuts away
    expect(insideRing(L, [2, 0])).toBe(false);
  });
});
