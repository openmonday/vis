import { describe, expect, it } from 'vitest';
import { SLOP, alphaMask, boxesMeet, inBox, isClick, maskHit, pickFront } from '../../../src/client/app/pick.js';

// A mask from rows of '#' (ink) and '.' (none).
function maskOf(rows) {
  const width = rows[0].length, height = rows.length;
  const data = new Uint8ClampedArray(width * height * 4);
  rows.forEach((row, y) => [...row].forEach((c, x) => { data[(y * width + x) * 4 + 3] = c === '#' ? 255 : 0; }));
  return alphaMask({ data, width, height });
}

describe('isClick', () => {
  it('counts a press that stays within the slop as a click', () => {
    expect(isClick([10, 10], [10, 10])).toBe(true);
    expect(isClick([10, 10], [13, 12])).toBe(true);
    expect(isClick([10, 10], [10 + SLOP, 10])).toBe(true);
  });

  it('counts a press that moved further as a drag', () => {
    expect(isClick([10, 10], [15, 10])).toBe(false);
    expect(isClick([10, 10], [14, 14])).toBe(false);
  });
});

describe('alphaMask and maskHit', () => {
  const mask = maskOf([
    '.....',
    '.##..',
    '.##..',
    '.....',
  ]);

  it('keeps the alpha channel', () => {
    expect(mask.width).toBe(5);
    expect(mask.height).toBe(4);
    expect([...mask.alpha]).toEqual([0, 0, 0, 0, 0, 0, 255, 255, 0, 0, 0, 255, 255, 0, 0, 0, 0, 0, 0, 0]);
  });

  it('hits where there is ink and misses where there is none', () => {
    expect(maskHit(mask, 1, 1)).toBe(true);
    expect(maskHit(mask, 2.4, 2.2)).toBe(true);
    expect(maskHit(mask, 4, 0)).toBe(false);
    expect(maskHit(mask, 0, 3)).toBe(false);
  });

  it('forgives a near miss within the radius, measured round', () => {
    expect(maskHit(mask, 3, 1, 1)).toBe(true);
    expect(maskHit(mask, 4, 1, 1)).toBe(false);
    expect(maskHit(mask, 3, 3, 1)).toBe(false); // the corner is sqrt(2) away
    expect(maskHit(mask, 3, 3, 2)).toBe(true);
  });

  it('is safe outside the mask', () => {
    expect(maskHit(mask, -10, -10, 2)).toBe(false);
    expect(maskHit(mask, 50, 2, 3)).toBe(false);
    expect(maskHit(mask, -1, 1, 1)).toBe(false);
    expect(maskHit(mask, -1, 1, 2)).toBe(true);
  });

  it('ignores faint ink', () => {
    const data = new Uint8ClampedArray([0, 0, 0, 20]);
    expect(maskHit(alphaMask({ data, width: 1, height: 1 }), 0, 0)).toBe(false);
  });
});

describe('pickFront', () => {
  const items = [
    { id: 'back', box: [0, 0, 10, 10] },
    { id: 'middle', box: [5, 5, 15, 15] },
    { id: 'front', box: [8, 8, 20, 20] },
  ];

  it('takes the frontmost item that hits', () => {
    expect(pickFront(items, [9, 9], () => true).id).toBe('front');
    expect(pickFront(items, [6, 6], () => true).id).toBe('middle');
    expect(pickFront(items, [1, 1], () => true).id).toBe('back');
  });

  it('looks behind an item whose box holds the point but whose ink does not', () => {
    expect(pickFront(items, [9, 9], (item) => item.id !== 'front').id).toBe('middle');
  });

  it('returns an occluder too, so the caller can tell that it hides what is behind', () => {
    const withHouse = [...items, { id: null, box: [0, 0, 30, 30] }];
    expect(pickFront(withHouse, [9, 9], () => true).id).toBe(null);
  });

  it('returns null when nothing is under the point', () => {
    expect(pickFront(items, [50, 50], () => true)).toBe(null);
    expect(pickFront(items, [9, 9], () => false)).toBe(null);
  });

  it('tests the ink only of items whose box holds the point', () => {
    const tested = [];
    pickFront(items, [1, 1], (item) => { tested.push(item.id); return false; });
    expect(tested).toEqual(['back']);
  });
});

describe('boxes', () => {
  it('inBox includes the edges', () => {
    expect(inBox([0, 0, 2, 2], [2, 0])).toBe(true);
    expect(inBox([0, 0, 2, 2], [2.1, 0])).toBe(false);
  });

  it('boxesMeet', () => {
    expect(boxesMeet([0, 0, 2, 2], [1, 1, 3, 3])).toBe(true);
    expect(boxesMeet([0, 0, 2, 2], [2, 2, 3, 3])).toBe(true);
    expect(boxesMeet([0, 0, 2, 2], [2.5, 0, 3, 3])).toBe(false);
  });
});
