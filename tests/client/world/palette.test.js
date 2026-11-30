import { describe, expect, it } from 'vitest';
import { oklch } from '../../../src/client/world/colour.js';
import { BUILDING_COLOURS, THEME_COLOURS, TREE_COLOURS, assignColours, tone } from '../../../src/client/world/palette.js';

const lightness = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

describe('oklch', () => {
  it('gives white, black and a grey', () => {
    expect(oklch(1, 0, 0)).toBe('#ffffff');
    expect(oklch(0, 0, 0)).toBe('#000000');
    expect(oklch(0.6, 0, 0)).toMatch(/^#([0-9a-f]{2})\1\1$/);
  });
});

describe('the theme palette', () => {
  it('darkens every colour from the earliest date to the latest', () => {
    for (const entry of THEME_COLOURS) {
      const steps = [0, 0.25, 0.5, 0.75, 1].map((t) => lightness(tone(entry, t)));
      steps.slice(1).forEach((l, i) => expect(l).toBeLessThan(steps[i]));
    }
  });

  it('keeps the first eight hues at least 35 degrees apart, whatever their kind', () => {
    const hues = THEME_COLOURS.slice(0, 8).map(({ hue }) => hue);
    for (let i = 0; i < hues.length; i++) {
      for (let j = i + 1; j < hues.length; j++) {
        const d = Math.abs(hues[i] - hues[j]) % 360;
        expect(Math.min(d, 360 - d)).toBeGreaterThanOrEqual(35);
      }
    }
  });

  it('gives each theme the next colour of its kind, in the order the themes began, stable as themes are added', () => {
    const themes = [
      { label: 'B', type: 'building', date: '2024-02-01' },
      { label: 'A', type: 'building', date: '2024-01-01' },
      { label: 'T', type: 'tree', date: '2024-01-15' },
    ];
    const colours = assignColours(themes);
    expect(colours.get('A')).toBe(BUILDING_COLOURS[0]);
    expect(colours.get('B')).toBe(BUILDING_COLOURS[1]);
    expect(colours.get('T')).toBe(TREE_COLOURS[0]);
    const more = assignColours([...themes, { label: 'C', type: 'building', date: '2024-03-01' }]);
    expect(['A', 'B', 'T'].map((l) => more.get(l))).toEqual(['A', 'B', 'T'].map((l) => colours.get(l)));
  });
});
