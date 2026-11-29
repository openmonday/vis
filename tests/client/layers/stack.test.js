import { describe, expect, it } from 'vitest';
import { buildLayers, DEFAULT_LAYER_CHOICE, LAYER_CHOICES, visibleLayers } from '../../../src/client/layers/stack.js';
import { buildBase } from '../../../src/client/layers/base.js';

const summaries = [{ id: 'session', theme: 'Writing', date: '2026-01-05', impact: 3 }];
const mapping = { types: ['tree'], themes: { Writing: 'tree' } };

describe('the layer switcher', () => {
  it('defaults to up to base and offers a choice for both modes', () => {
    expect(DEFAULT_LAYER_CHOICE).toBe('up-to:base');
    expect(LAYER_CHOICES).toEqual([
      { value: 'up-to:base', label: 'Up to base' },
      { value: 'only:base', label: 'Only base' },
    ]);
    expect(visibleLayers(DEFAULT_LAYER_CHOICE)).toEqual(['base']);
    expect(visibleLayers('only:base')).toEqual(['base']);
  });

  it('distinguishes cumulative and isolated views within an ordered stack', () => {
    const order = ['base', 'boundaries', 'objects'];
    expect(visibleLayers('up-to:boundaries', order)).toEqual(['base', 'boundaries']);
    expect(visibleLayers('only:boundaries', order)).toEqual(['boundaries']);
  });

  it('rejects an unknown mode or layer explicitly', () => {
    expect(() => visibleLayers('all:base')).toThrow(/unknown layer choice/);
    expect(() => visibleLayers('only:unknown')).toThrow(/unknown layer choice/);
  });
});

describe('buildLayers', () => {
  it('builds the base from the requested summaries, mapping and layout methods', () => {
    expect(buildLayers('only:base', summaries, mapping, 'hash-slots', 'lot-grid'))
      .toEqual({ base: buildBase(summaries, mapping, 'hash-slots', 'lot-grid') });
  });
});
