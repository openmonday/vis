import { describe, expect, it } from 'vitest';
import { hashString } from '../../../src/client/world/hash.js';
import { shadeLightness, themeStyle } from '../../../src/client/world/style.js';

describe('themeStyle', () => {
  it('gives the same theme the same style every time', () => {
    expect(themeStyle('Gardening')).toEqual(themeStyle('Gardening'));
  });

  it('gives two different themes different styles', () => {
    expect(themeStyle('Gardening')).not.toEqual(themeStyle('Cooking'));
  });

  it('keeps every value inside its bounded range', () => {
    for (const label of ['Gardening', 'Cooking', 'Rust errors', '', 'ünïcode', 'x'.repeat(200)]) {
      const s = themeStyle(label);
      expect(s.hue).toBeGreaterThanOrEqual(0);
      expect(s.hue).toBeLessThan(360);
      expect(s.saturation).toBeGreaterThanOrEqual(0.5);
      expect(s.saturation).toBeLessThanOrEqual(0.7);
      expect(s.layers).toBeGreaterThanOrEqual(3);
      expect(s.layers).toBeLessThanOrEqual(5);
      expect(s.cutJitter).toBeGreaterThanOrEqual(0.03);
      expect(s.cutJitter).toBeLessThanOrEqual(0.06);
    }
  });
});

describe('shadeLightness', () => {
  it('gives the light end at t=0 and the dark end at t=1, inside the palette range', () => {
    const s = themeStyle('Gardening');
    expect(shadeLightness(s, 0)).toBeCloseTo(s.lightRange.light);
    expect(shadeLightness(s, 1)).toBeCloseTo(s.lightRange.dark);
    expect(shadeLightness(s, 0.5)).toBeGreaterThan(s.lightRange.dark);
    expect(shadeLightness(s, 0.5)).toBeLessThan(s.lightRange.light);
  });

  it('clamps shades outside 0 to 1', () => {
    const s = themeStyle('Gardening');
    expect(shadeLightness(s, -3)).toBe(shadeLightness(s, 0));
    expect(shadeLightness(s, 9)).toBe(shadeLightness(s, 1));
  });
});

describe('hashString', () => {
  it('matches the FNV-1a values for known inputs', () => {
    expect(hashString('')).toBe(0x811c9dc5);
    expect(hashString('a')).toBe(0xe40c292c);
  });
});
