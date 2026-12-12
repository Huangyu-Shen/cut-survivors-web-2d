import { describe, expect, it } from 'vitest';
import raw from '../../../data/difficulty.json';
import { readDifficulty } from '../../../src/content';

const clone = () => JSON.parse(JSON.stringify(raw)) as Record<string, any>;
const read = (file: unknown) => readDifficulty(file, 3);

describe('readDifficulty', () => {
  it('reads the shipped file', () => {
    expect(read(raw).baseLayers).toHaveLength(3);
  });

  it.each([
    ['a missing floor', (f: any) => { f.base.layers.pop(); }, 'base.layers'],
    ['a zero hp column', (f: any) => { f.base.layers[1].hp = 0; }, 'base.layers[1].hp'],
    ['a missing rage', (f: any) => { delete f.rage; }, 'rage'],
    ['a curve short of a floor', (f: any) => { f.curve.pop(); }, 'curve'],
    ['curve seconds that go back', (f: any) => { f.curve[0][1][0] = 0; }, 'curve[0]'],
    ['a missing adaptive table', (f: any) => { delete f.adaptive; }, 'adaptive'],
    ['a threshold above 1', (f: any) => { f.adaptive.easeThreshold = 1.5; }, 'adaptive.easeThreshold'],
    ['a missing weight', (f: any) => { delete f.adaptive.scaleWeights.count; }, 'adaptive.scaleWeights.count'],
    ['easing faster than winning back', (f: any) => { f.adaptive.maxStepDown = 0.5; f.adaptive.maxStepUp = 0.1; }, 'maxStepDown'],
    ['pushing faster than easing', (f: any) => { f.adaptive.pushStep = 0.5; }, 'pushStep'],
    ['no boss cap', (f: any) => { delete f.bossScaleCap; }, 'bossScaleCap'],
  ])('refuses %s, naming the file and the field', (_, mutate, field) => {
    const file = clone();
    mutate(file);
    expect(() => read(file)).toThrow(new RegExp(`data/difficulty.json.*${field.replace(/[[\]]/g, '\\$&')}`));
  });
});
