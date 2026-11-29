import { describe, expect, it } from 'vitest';
import { arrangeRegions } from '../../../../../src/client/layers/base/region/index.js';
import { FIXTURE, hardChecks } from './shared-checks.js';

hardChecks('sampling');

describe('sampling: candidates', () => {
  it('places many regions in a crowded set without giving up', () => {
    const many = Array.from({ length: 40 }, (_, i) => ({ label: `R${String(i).padStart(2, '0')}`, count: 2, area: 4 }));
    const centres = arrangeRegions(many, 'sampling');
    expect(centres.size).toBe(40);
  });
});
