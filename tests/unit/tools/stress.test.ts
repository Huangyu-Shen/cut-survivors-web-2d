import { describe, expect, it } from 'vitest';
import { stressRun, type Measured } from '../../../tools/stress.mjs';

const time = new Date(2026, 0, 6, 9, 5, 7); // local time, every part needs its zero

const passing = (gpu: string): Measured => ({
  result: { passed: true, valid: true, invalid: [], failures: [], fps: 60, slowShare: 0, hitches: 0, longestMs: 17, gpu, canvas: { width: 2560, height: 1440 } },
  shot: new Uint8Array([1]),
});

interface Setup {
  builds?: boolean;
  power?: () => string;
  measure?: (card: string) => Measured;
}

async function attempt({ builds = true, power = () => 'plugged', measure = passing }: Setup = {}) {
  const measured: [string, string][] = [], saved: Record<string, unknown> = {}, lines: string[] = [];
  const result = await stressRun({
    time,
    build: () => builds,
    power,
    measure: async card => { measured.push([card.name, card.flag]); return measure(card.name); },
    save: (name, content) => { saved[name] = content; },
    log: line => { lines.push(line); },
  });
  const report = (name: string) => JSON.parse(saved[`20260106-090507-${name}.json`] as string);
  return { result, measured, saved, text: lines.join('\n'), report };
}

describe('stressRun', () => {
  it('measures both cards with their own launch flag and keeps a result and a screenshot of each', async () => {
    const { result, measured, saved, report } = await attempt();
    expect(result).toEqual({ ok: true });
    expect(measured).toEqual([['intel', '--force_low_power_gpu'], ['nvidia', '--force_high_performance_gpu']]);
    expect(Object.keys(saved).sort()).toEqual([
      '20260106-090507-intel.json', '20260106-090507-intel.png',
      '20260106-090507-nvidia.json', '20260106-090507-nvidia.png',
    ]);
    expect(report('intel')).toMatchObject({ passed: true, power: 'plugged' });
  });

  it('fails when one card fails, and still measures the other', async () => {
    const { result, measured, text } = await attempt({
      measure: card => card === 'intel'
        ? { ...passing(card), result: { ...passing(card).result, passed: false, failures: ['平均帧数 40.0，低于 59'] } }
        : passing(card),
    });
    expect(result).toEqual({ ok: false });
    expect(measured).toHaveLength(2);
    expect(text).toContain('平均帧数 40.0，低于 59');
  });

  it('goes on to the next card when a run breaks, and says what broke', async () => {
    const { result, measured, saved, text } = await attempt({
      measure: card => { if (card === 'intel') throw new Error('browser closed'); return passing(card); },
    });
    expect(result).toEqual({ ok: false });
    expect(measured).toHaveLength(2);
    expect(Object.keys(saved)).toContain('20260106-090507-nvidia.json');
    expect(text).toContain('browser closed');
  });

  it('counts no result measured on battery', async () => {
    const { result, report } = await attempt({ power: () => 'battery' });
    expect(result).toEqual({ ok: false });
    for (const card of ['intel', 'nvidia']) {
      expect(report(card)).toMatchObject({ valid: false, passed: false, power: 'battery' });
      expect(report(card).invalid).toEqual(['测量时用的是电池供电']);
    }
  });

  it('counts no result when the power cable came out during the run', async () => {
    let asked = 0;
    const { report } = await attempt({ power: () => (++asked === 2 ? 'battery' : 'plugged') });
    expect(report('intel')).toMatchObject({ valid: false, passed: false });
    expect(report('nvidia')).toMatchObject({ valid: true, passed: true });
  });

  it('opens no browser when the build fails', async () => {
    const { result, measured, saved } = await attempt({ builds: false });
    expect(result).toEqual({ ok: false });
    expect(measured).toEqual([]);
    expect(saved).toEqual({});
  });
});
