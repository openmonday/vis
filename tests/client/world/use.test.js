import { describe, expect, it } from 'vitest';
import { USES, hasShopfront, shopNameFor, useFor } from '../../../src/client/world/use.js';

describe('useFor', () => {
  it('gives one session always the same use, and only known uses', () => {
    for (let i = 0; i < 50; i++) {
      const id = `s-${i}`;
      expect(useFor(id, true)).toBe(useFor(id, true));
      expect(USES).toContain(useFor(id, true));
      expect(USES).toContain(useFor(id, false));
    }
  });

  it('makes a street building more often a shop or a cafe than a plain one', () => {
    const ids = Array.from({ length: 400 }, (_, i) => `id-${i}`);
    const shopLike = (street) => ids.filter((id) => hasShopfront(useFor(id, street))).length / ids.length;
    expect(shopLike(true)).toBeGreaterThan(shopLike(false));
    expect(shopLike(false)).toBe(0);
  });
});

describe('shopNameFor', () => {
  const keywords = ['Bakery', 'Tea House', 'Books'];

  it('names only a use with a shopfront: a home or an office has no shop name', () => {
    expect(shopNameFor('a', 'home', keywords)).toBeNull();
    expect(shopNameFor('a', 'office', keywords)).toBeNull();
  });

  it('takes one of the session keywords, the same one for the same session', () => {
    expect(keywords).toContain(shopNameFor('a', 'shop', keywords));
    expect(shopNameFor('a', 'cafe', keywords)).toBe(shopNameFor('a', 'cafe', keywords));
  });

  it('gives no name when there are no keywords', () => {
    expect(shopNameFor('a', 'shop', [])).toBeNull();
  });
});
