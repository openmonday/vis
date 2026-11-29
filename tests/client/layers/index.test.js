import { describe, expect, it } from 'vitest';
import { buildLayers, DEFAULT_LAYER_CHOICE, LAYER_CHOICES, visibleLayers } from '../../../src/client/layers/index.js';
import { buildBase } from '../../../src/client/layers/base/model.js';
import { buildBoundaries } from '../../../src/client/layers/boundaries/model.js';

const summaries = [{ id: 'session', theme: 'Writing', date: '2026-01-05', impact: 3 }];
const mapping = { types: ['tree'], themes: { Writing: 'tree' } };

describe('the layer switcher', () => {
  it('defaults to up to details and offers a choice for both modes', () => {
    expect(DEFAULT_LAYER_CHOICE).toBe('up-to:details');
    expect(LAYER_CHOICES).toEqual([
      { value: 'up-to:base', label: 'Up to base' },
      { value: 'up-to:boundaries', label: 'Up to boundaries' },
      { value: 'up-to:objects', label: 'Up to objects' },
      { value: 'up-to:ground', label: 'Up to ground' },
      { value: 'up-to:details', label: 'Up to details' },
      { value: 'only:base', label: 'Only base' },
      { value: 'only:boundaries', label: 'Only boundaries' },
      { value: 'only:objects', label: 'Only objects' },
      { value: 'only:ground', label: 'Only ground' },
      { value: 'only:details', label: 'Only details' },
    ]);
    expect(visibleLayers(DEFAULT_LAYER_CHOICE)).toEqual(['base', 'boundaries', 'objects', 'ground', 'details']);
    expect(visibleLayers('only:base')).toEqual(['base']);
    expect(visibleLayers('only:details')).toEqual(['details']);
  });

  it('distinguishes cumulative and isolated views within the registered stack', () => {
    expect(visibleLayers('up-to:boundaries')).toEqual(['base', 'boundaries']);
    expect(visibleLayers('only:boundaries')).toEqual(['boundaries']);
    expect(visibleLayers('up-to:objects')).toEqual(['base', 'boundaries', 'objects']);
    expect(visibleLayers('only:objects')).toEqual(['objects']);
    expect(visibleLayers('up-to:ground')).toEqual(['base', 'boundaries', 'objects', 'ground']);
    expect(visibleLayers('only:ground')).toEqual(['ground']);
  });

  it('rejects an unknown mode or layer explicitly', () => {
    expect(() => visibleLayers('all:base')).toThrow(/unknown layer choice/);
    expect(() => visibleLayers('only:unknown')).toThrow(/unknown layer choice/);
  });
});

describe('buildLayers', () => {
  it('builds the base from the requested summaries, mapping, layout and containment', () => {
    expect(buildLayers('only:base', summaries, mapping, 'force', 'circle'))
      .toEqual({ base: buildBase(summaries, mapping, 'force', 'circle') });
  });

  it('builds the same boundaries and the unchanged base in either mode', () => {
    const args = [summaries, mapping, 'force', 'circle'];
    const { base } = buildLayers('only:base', ...args);
    const expected = { base, boundaries: buildBoundaries(base) };
    expect(buildLayers('only:boundaries', ...args)).toEqual(expected);
    expect(buildLayers('up-to:boundaries', ...args)).toEqual(expected);
  });

  it('builds the Objects after both prerequisite layers, even in isolation', () => {
    const args = [summaries, mapping, 'force', 'circle'];
    const lower = buildLayers('up-to:boundaries', ...args);
    const only = buildLayers('only:objects', ...args);
    const [{ id, x, z }] = lower.base.points;
    expect(only).toMatchObject({ ...lower, objects: [{ id, x, z, type: 'tree' }] });
    expect(buildLayers('up-to:objects', ...args)).toEqual(only);
  });

  it('joins Object types to the corresponding themes in both Ground views without changing lower layers', () => {
    const args = [[...summaries, { ...summaries[0], id: 'studio', theme: 'Studio' }], {
      types: ['tree', 'building'], themes: { Writing: 'tree', Studio: 'building' },
    }, 'force', 'circle'];
    const lower = buildLayers('up-to:objects', ...args);
    const { ground, ...prerequisites } = buildLayers('only:ground', ...args);

    expect(prerequisites).toEqual(lower);
    expect(new Set(ground.regionColours.keys())).toEqual(new Set(['Writing', 'Studio']));
    expect(ground.roads).toHaveLength(1);
    expect(ground.roads[0]).toMatchObject({ type: 'brick' });
    expect(ground.roads[0].edge).toBe(prerequisites.boundaries.edges[0]);
    expect(buildLayers('up-to:ground', ...args)).toEqual({ ...lower, ground });
  });

  it.each(['only:details', 'up-to:details'])('builds details without changing prerequisites for %s', (choice) => {
    // Two themes give a road between them, and the road carries the cars and people.
    const args = [[...summaries, { ...summaries[0], id: 'studio', theme: 'Studio' }], {
      types: ['tree', 'building'], themes: { Writing: 'tree', Studio: 'building' },
    }, 'force', 'circle'];
    const { details, ...prerequisites } = buildLayers(choice, ...args);
    expect(prerequisites).toEqual(buildLayers('up-to:ground', ...args));
    expect(details.length).toBeGreaterThan(0);
    expect(details.every(({ kind }) => kind === 'car' || kind === 'person')).toBe(true);
  });
});
