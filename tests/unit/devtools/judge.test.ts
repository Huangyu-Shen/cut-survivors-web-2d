import { describe, expect, it } from 'vitest';
import { judge, type Seen } from '../../../src/devtools/stress/judge';
import { makePacer } from '../../../src/devtools/stress/pace';

const RULES = {
  warmupSeconds: 5, seconds: 60, minFps: 59, slowMs: 20, slowShare: 0.01, hitchMs: 30, hitches: 3, longestMs: 50,
  softwareRenderers: ['swiftshader', 'llvmpipe', 'softpipe', 'software rasterizer', 'basic render driver', 'microsoft basic render'],
};
const ON_TIME = 1000 / 60;
const GOOD: Seen = {
  expect: 'intel', gpu: 'ANGLE (Intel, Intel(R) Iris(R) Xe Graphics)',
  renderer: 'ANGLE (Intel, Intel(R) Iris(R) Xe Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)',
  canvas: { width: 2560, height: 1440 }, screen: { width: 2560, height: 1440 },
};

/** 66 seconds of frames at 60 a second, with some replaced: index counts from the first measured frame. */
function frames(change: Record<number, number> = {}, warmup: Record<number, number> = {}): number[] {
  const list = Array.from({ length: 66 * 60 }, () => ON_TIME);
  for (const [i, ms] of Object.entries(warmup)) list[Number(i)] = ms;
  for (const [i, ms] of Object.entries(change)) list[5 * 60 + 10 + Number(i)] = ms;
  return list;
}

const spread = (n: number, ms: number): Record<number, number> => Object.fromEntries(Array.from({ length: n }, (_, i) => [i * 40, ms]));

describe('judge', () => {
  it('passes a minute of frames that all come on time', () => {
    const result = judge(frames(), RULES, GOOD);
    expect([result.passed, result.valid, result.failures]).toEqual([true, true, []]);
    expect(result.fps).toBeCloseTo(60, 1);
    expect(result.seconds).toBeCloseTo(60, 0);
  });

  it.each([
    ['too many slow frames', spread(40, 21), '慢帧'],
    ['four hitches', spread(4, 33.4), '明显卡顿'],
    ['one long stall', { 100: 60 }, '最长'],
  ])('fails %s and says which rule', (_, change, rule) => {
    const result = judge(frames(change), RULES, GOOD);
    expect(result.passed).toBe(false);
    expect(result.failures).toHaveLength(1);
    expect(result.failures[0]).toContain(rule);
  });

  it('fails a low average', () => {
    const result = judge(Array.from({ length: 3900 }, () => 1000 / 58), RULES, GOOD);
    expect(result.failures.join()).toContain('平均帧数');
  });

  it('leaves the warm-up out', () => {
    expect(judge(frames({}, { 3: 400, 20: 90 }), RULES, GOOD).passed).toBe(true);
  });

  it('does not pass a run that ended before its minute', () => {
    expect(judge(frames().slice(0, 600), RULES, GOOD).passed).toBe(false);
  });

  it.each([
    ['the wrong card for the integrated run', { ...GOOD, gpu: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 3070 Ti)' }, '显卡'],
    ['the wrong card for the discrete run', { ...GOOD, expect: 'nvidia' }, '显卡'],
    ['a canvas smaller than the screen', { ...GOOD, canvas: { width: 1280, height: 720 } }, '画面'],
  ])('calls %s not valid', (_, seen, why) => {
    const result = judge(frames(), RULES, seen);
    expect(result.valid).toBe(false);
    expect(result.passed).toBe(false);
    expect(result.invalid.join()).toContain(why);
  });

  it.each(['SwiftShader', 'llvmpipe (LLVM 15.0.7, 256 bits)', 'Microsoft Basic Render Driver'])(
    'refuses the software renderer %s even when every frame is on time',
    renderer => {
      const result = judge(frames(), RULES, { ...GOOD, renderer });
      expect(result.valid).toBe(false);
      expect(result.passed).toBe(false);
      expect(result.invalid.join()).toContain('软件渲染');
    },
  );
});

describe('makePacer', () => {
  it.each([60, 120, 240])('draws 60 evenly spaced frames a second on a %d Hz screen', hertz => {
    const due = makePacer(60);
    const drawn: number[] = [];
    for (let i = 0; i < hertz * 10; i++) {
      const now = (i * 1000) / hertz + (i % 3 - 1) * 0.3; // refresh times wobble a little
      if (due(now)) drawn.push(now);
    }
    const gaps = drawn.slice(1).map((t, i) => t - drawn[i]!);
    expect(drawn.length).toBe(600);
    expect(Math.max(...gaps)).toBeLessThan(18);
    expect(Math.min(...gaps)).toBeGreaterThan(15);
  });

  it('draws once after a stall and carries on from there', () => {
    const due = makePacer(60);
    due(0);
    expect([due(500), due(504), due(517)]).toEqual([true, false, true]);
  });
});
