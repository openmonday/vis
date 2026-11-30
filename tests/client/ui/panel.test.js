import { describe, expect, it } from 'vitest';
import { coveredInsets } from '../../../src/client/ui/panel.js';

const rect = (left, top, width, height) => ({ left, top, width, height, right: left + width, bottom: top + height });

describe('coveredInsets', () => {
  it('takes a tall left column off the left side', () => {
    expect(coveredInsets([rect(20, 20, 212, 400)], 1440, 900)).toEqual({ left: 252, top: 0, right: 0, bottom: 0 });
  });

  it('takes wide bars off the top and the bottom', () => {
    const inset = coveredInsets([rect(10, 10, 370, 42), rect(10, 780, 370, 54)], 390, 844);
    expect(inset).toEqual({ left: 0, top: 72, right: 0, bottom: 84 });
  });

  it('ignores controls that are empty or off the canvas', () => {
    expect(coveredInsets([rect(0, 0, 0, 0), rect(2000, 10, 100, 100)], 1440, 900)).toEqual({ left: 0, top: 0, right: 0, bottom: 0 });
  });
});
