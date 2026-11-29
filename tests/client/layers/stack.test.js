import { describe, expect, it } from 'vitest';
import { buildLayers, DEFAULT_LAYER_CHOICE, LAYER_CHOICES, visibleLayers } from '../../../src/client/layers/stack.js';
import { buildBase } from '../../../src/client/layers/base.js';
import { buildBoundaries } from '../../../src/client/layers/boundaries.js';

const summaries = [{ id: 'session', theme: 'Writing', date: '2026-01-05', impact: 3 }];
const mapping = { types: ['tree'], themes: { Writing: 'tree' } };

describe('the layer switcher', () => {
  it('defaults to up to base and offers a choice for both modes', () => {
    expect(DEFAULT_LAYER_CHOICE).toBe('up-to:base');
    expect(LAYER_CHOICES).toEqual([
      { value: 'up-to:base', label: 'Up to base' },
      { value: 'up-to:boundaries', label: 'Up to boundaries' },
      { value: 'up-to:objects', label: 'Up to objects' },
      { value: 'only:base', label: 'Only base' },
      { value: 'only:boundaries', label: 'Only boundaries' },
      { value: 'only:objects', label: 'Only objects' },
    ]);
    expect(visibleLayers(DEFAULT_LAYER_CHOICE)).toEqual(['base']);
    expect(visibleLayers('only:base')).toEqual(['base']);
  });

  it('distinguishes cumulative and isolated views within the registered stack', () => {
    expect(visibleLayers('up-to:boundaries')).toEqual(['base', 'boundaries']);
    expect(visibleLayers('only:boundaries')).toEqual(['boundaries']);
    expect(visibleLayers('up-to:objects')).toEqual(['base', 'boundaries', 'objects']);
    expect(visibleLayers('only:objects')).toEqual(['objects']);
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

  it('builds the same boundaries and the unchanged base in either mode', () => {
    const args = [summaries, mapping, 'hash-slots', 'lot-grid'];
    const { base } = buildLayers('only:base', ...args);
    const expected = { base, boundaries: buildBoundaries(base) };
    expect(buildLayers('only:boundaries', ...args)).toEqual(expected);
    expect(buildLayers('up-to:boundaries', ...args)).toEqual(expected);
  });

  it('builds the Objects after both prerequisite layers, even in isolation', () => {
    const args = [summaries, mapping, 'hash-slots', 'line'];
    const lower = buildLayers('up-to:boundaries', ...args);
    const only = buildLayers('only:objects', ...args);
    const [{ id, x, z }] = lower.base.points;
    expect(only).toMatchObject({ ...lower, objects: [{ id, x, z, type: 'tree' }] });
    expect(buildLayers('up-to:objects', ...args)).toEqual(only);
  });
});
