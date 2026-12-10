// R6: effect caps live in data/render_looks.json (effects), and pools build their
// graphics up front. A line that makes a graphic must carry the "// pool:" mark.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (file: string): string => readFileSync(`src/render/${file}`, 'utf8');
const HOW = '上限读 data/render_looks.json 的 effects，由 createFxStage / render/stage.ts 传入';

describe('effect caps stay in data', () => {
  it.each(['fx/attacks.ts', 'fx/bursts.ts', 'fx/numbers.ts', 'fx/figures.ts'])('gives no factory in %s a numeric default cap', file => {
    const found = read(file).match(/function make(Attacks|Bursts|Numbers|Tracker|Blades)\([^)]*=\s*\d/g);
    expect(found, `${file}: ${HOW}`).toBeNull();
  });

  it('does not hard-code the orbit blade cap in the battle draw', () => {
    expect(read('stage.ts').includes('Math.min(8'), HOW).toBe(false);
  });

  it.each(['fx/attacks.ts', 'fx/bursts.ts'])('makes graphics only while building a pool in %s', file => {
    const loose = read(file).split('\n').filter(line => line.includes('new Graphics(') && !line.includes('// pool:'));
    expect(loose, `${file}: 战斗中不要新建图形，复用开局建好的池`).toEqual([]);
  });
});
