import { describe, expect, it } from 'vitest';
import {
  FullscreenError, acquireFullscreen, cardsFor, evidenceName, parseArgs, powerSource, selectCards,
  shortCommit, shouldRetryWithKiosk, stressRun, type Measured,
} from '../../../tools/stress.mjs';

const time = new Date(2026, 0, 6, 9, 5, 7); // local time, every part needs its zero

const passing = (gpu: string): Measured => ({
  result: { passed: true, valid: true, invalid: [], failures: [], fps: 60, slowShare: 0, hitches: 0, longestMs: 17, gpu, canvas: { width: 2560, height: 1440 } },
  shot: new Uint8Array([1]),
  fullscreen: 'cdp',
});

interface Setup {
  platform?: string;
  label?: string;
  cards?: ReturnType<typeof cardsFor>;
  builds?: boolean;
  power?: () => string;
  measure?: (card: string) => Measured;
}

async function attempt({ platform = 'win32', label = 'run', cards = cardsFor(platform), builds = true, power = () => 'plugged', measure = passing }: Setup = {}) {
  const measured: [string, string | null][] = [], saved: Record<string, unknown> = {}, lines: string[] = [];
  const result = await stressRun({
    time,
    platform,
    label,
    cards,
    build: () => builds,
    power,
    measure: async card => { measured.push([card.name, card.flag]); return measure(card.name); },
    save: (name, content) => { saved[name] = content; },
    log: line => { lines.push(line); },
  });
  const report = (name: string) => JSON.parse(saved[evidenceName('20260106-090507', platform, name, label, 'json')] as string);
  return { result, measured, saved, text: lines.join('\n'), report };
}

describe('stressRun', () => {
  it('measures both Windows cards with their own launch flag and keeps a result and a screenshot of each', async () => {
    const { result, measured, saved, report } = await attempt();
    expect(result).toEqual({ ok: true });
    expect(measured).toEqual([['intel', '--force_low_power_gpu'], ['nvidia', '--force_high_performance_gpu']]);
    expect(Object.keys(saved).sort()).toEqual([
      '20260106-090507-win32-intel-run.json', '20260106-090507-win32-intel-run.png',
      '20260106-090507-win32-nvidia-run.json', '20260106-090507-win32-nvidia-run.png',
    ]);
    expect(report('intel')).toMatchObject({ passed: true, power: 'plugged', platform: 'win32', fullscreen: 'cdp' });
  });

  it('measures the single Mac graphics tier once, with no launch flag and the label in the names', async () => {
    const { result, measured, saved, report } = await attempt({ platform: 'darwin', label: 'm1' });
    expect(result).toEqual({ ok: true });
    expect(measured).toEqual([['gpu', null]]);
    expect(Object.keys(saved).sort()).toEqual([
      '20260106-090507-darwin-gpu-m1.json', '20260106-090507-darwin-gpu-m1.png',
    ]);
    expect(report('gpu')).toMatchObject({ passed: true, platform: 'darwin', label: 'm1', card: 'gpu' });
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

  it('prints the large-effect numbers of a run that reports them', async () => {
    const { text } = await attempt({
      measure: card => ({ ...passing(card), result: { ...passing(card).result, effects: { peakBig: 12, meanBig: 4.26, budgetHits: 7, nearAlphaMean: 0.311, created: 0 } } }),
    });
    expect(text).toContain('大面积特效 峰值 12，平均 4.3，超预算 7 次，主角旁平均不透明度 0.31，新建图形 0');
  });

  it('goes on to the next card when a run breaks, and says what broke', async () => {
    const { result, measured, saved, text } = await attempt({
      measure: card => { if (card === 'intel') throw new Error('browser closed'); return passing(card); },
    });
    expect(result).toEqual({ ok: false });
    expect(measured).toHaveLength(2);
    expect(Object.keys(saved)).toContain('20260106-090507-win32-nvidia-run.json');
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

  it('records the Chrome version and the commit in every report, and says unknown when neither is known', async () => {
    const lines: string[] = [], saved: Record<string, unknown> = {};
    await stressRun({
      time, platform: 'darwin', label: 'm2', cards: cardsFor('darwin'), commit: () => 'abc1234', build: () => true, power: () => 'plugged',
      measure: async () => ({ ...passing('gpu'), chrome: 'Chrome/150.0.1' }),
      save: (name, content) => { saved[name] = content; }, log: line => { lines.push(line); },
    });
    expect(JSON.parse(saved['20260106-090507-darwin-gpu-m2.json'] as string)).toMatchObject({ chrome: 'Chrome/150.0.1', commit: 'abc1234' });
    const bare = await attempt({ platform: 'darwin' });
    expect(bare.report('gpu')).toMatchObject({ chrome: 'unknown', commit: 'unknown' });
  });

  it('reads the short commit from git output and falls back when git fails', () => {
    expect(shortCommit(() => ({ status: 0, stdout: 'abc1234\n' }))).toBe('abc1234');
    expect(shortCommit(() => ({ status: 128, stdout: '' }))).toBe('unknown');
    expect(shortCommit(() => ({ status: 0, stdout: '\n' }))).toBe('unknown');
    expect(shortCommit(() => { throw new Error('no git'); })).toBe('unknown');
  });

  it('opens no browser when the build fails', async () => {
    const { result, measured, saved } = await attempt({ builds: false });
    expect(result).toEqual({ ok: false });
    expect(measured).toEqual([]);
    expect(saved).toEqual({});
  });
});

describe('card selection', () => {
  it('gives macOS one unified tier and Windows two', () => {
    expect(cardsFor('darwin').map(card => card.name)).toEqual(['gpu']);
    expect(cardsFor('win32').map(card => card.name)).toEqual(['intel', 'nvidia']);
    expect(cardsFor('linux')).toHaveLength(1);
  });

  it('measures only the card asked for with --card', () => {
    expect(selectCards(cardsFor('win32'), 'nvidia').map(card => card.name)).toEqual(['nvidia']);
    expect(selectCards(cardsFor('win32'), '')).toHaveLength(2);
  });

  it('refuses a card name it does not know, naming the ones it does', () => {
    expect(() => selectCards(cardsFor('darwin'), 'nvidia')).toThrow(/未知的显卡档：nvidia/);
    expect(() => selectCards(cardsFor('win32'), 'amd')).toThrow(/intel、nvidia/);
  });
});

describe('parseArgs', () => {
  it('defaults to measuring every card with the run label', () => {
    expect(parseArgs([])).toEqual({ card: '', noBuild: false, dryRun: false, label: 'run', skills: false, hud: false });
  });

  it('reads every option', () => {
    expect(parseArgs(['--card=gpu', '--no-build', '--dry-run', '--label=m1'])).toEqual({ card: 'gpu', noBuild: true, dryRun: true, label: 'm1', skills: false, hud: false });
  });

  it('adds the skill load only when asked', () => {
    expect(parseArgs(['--skills']).skills).toBe(true);
    expect(parseArgs([]).skills).toBe(false);
  });

  it('mounts the DOM HUD only when asked', () => {
    expect(parseArgs(['--hud']).hud).toBe(true);
  });

  it('keeps a label safe for a file name', () => {
    expect(parseArgs(['--label=a/b c']).label).toBe('a_b_c');
    expect(parseArgs(['--label=']).label).toBe('run');
  });

  it('refuses an unknown argument', () => {
    expect(() => parseArgs(['--fast'])).toThrow(/不认识的参数/);
  });
});

describe('evidenceName', () => {
  it('puts the stamp, platform, card and label in that order', () => {
    expect(evidenceName('20261209-120000', 'darwin', 'gpu', 'm1', 'json')).toBe('20261209-120000-darwin-gpu-m1.json');
    expect(evidenceName('20261209-120000', 'win32', 'nvidia', 'run', 'png')).toBe('20261209-120000-win32-nvidia-run.png');
  });
});

describe('powerSource', () => {
  const fake = (darwin: string, windows: string) => (command: string) => ({
    stdout: command === 'pmset' ? darwin : windows,
  });

  it('reads pmset on macOS', () => {
    expect(powerSource('darwin', fake("Now drawing from 'AC Power'", ''))).toBe('plugged');
    expect(powerSource('darwin', fake("Now drawing from 'Battery Power'", ''))).toBe('battery');
    expect(powerSource('darwin', fake('garbage', ''))).toBe('unknown');
  });

  it('reads the .NET power status on Windows', () => {
    expect(powerSource('win32', fake('', 'Online'))).toBe('plugged');
    expect(powerSource('win32', fake('', 'Offline'))).toBe('battery');
    expect(powerSource('win32', fake('', ''))).toBe('unknown');
  });
});


interface FakeCdpOptions {
  fullscreenWorks?: boolean;
  state?: string;
  window?: { width: number; height: number };
}

function fakeCdp({ fullscreenWorks = true, state = 'maximized', window = { width: 1440, height: 812 } }: FakeCdpOptions = {}) {
  const calls: string[] = [];
  let windowState = state;
  const send = async (method: string, params?: any) => {
    if (method === 'Browser.getWindowForTarget') return { windowId: 1 };
    if (method === 'Browser.setWindowBounds') {
      calls.push(params.bounds.windowState);
      if (params.bounds.windowState === 'fullscreen' && !fullscreenWorks) throw new Error('the window manager said no');
      windowState = params.bounds.windowState;
      return {};
    }
    if (method === 'Browser.getWindowBounds') return { windowId: 1, bounds: { ...window, windowState } };
    throw new Error(`unexpected CDP call ${method}`);
  };
  return { calls, send };
}

function fakeAdapter(sizes: [number, number][], screen: [number, number], domWorks = false) {
  let index = 0;
  const calls: string[] = [];
  return {
    calls,
    async bringToFront() { calls.push('front'); },
    async readSize() {
      const [width, height] = sizes[Math.min(index++, sizes.length - 1)]!;
      return { inner: [width, height] as [number, number], screen };
    },
    async requestDomFullscreen() {
      calls.push('dom');
      if (domWorks) { sizes = [screen]; index = 0; }
    },
  };
}

describe('acquireFullscreen', () => {
  it('enters through the devtools window state on the first normal → fullscreen try', async () => {
    const cdp = fakeCdp(), adapter = fakeAdapter([[1200, 649], [1440, 900]], [1440, 900]);
    const mode = await acquireFullscreen({ page: {}, cdp, adapter, wait: async () => {} });
    expect(mode).toBe('cdp');
    expect(cdp.calls).toEqual(['normal', 'fullscreen']);
    expect(adapter.calls[0]).toBe('front');
  });

  it('falls back to a real click and requestFullscreen when the window state is refused', async () => {
    const cdp = fakeCdp({ fullscreenWorks: false });
    const adapter = fakeAdapter([[1200, 649]], [1440, 900], true);
    expect(await acquireFullscreen({ page: {}, cdp, adapter, wait: async () => {} })).toBe('dom');
    expect(adapter.calls).toContain('dom');
  });

  it('confirms a kiosk window that already fills the screen', async () => {
    const cdp = fakeCdp(), adapter = fakeAdapter([[1440, 900]], [1440, 900]);
    expect(await acquireFullscreen({ page: {}, cdp, adapter, kiosk: true, wait: async () => {} })).toBe('kiosk');
  });

  it('reports the actual window state and both sizes when every path fails', async () => {
    const cdp = fakeCdp({ fullscreenWorks: false });
    const adapter = fakeAdapter([[1200, 649]], [1440, 900]);
    const error = await acquireFullscreen({ page: {}, cdp, adapter, timeoutMs: 300, pollMs: 100, wait: async () => {} })
      .catch((reason: unknown) => reason);
    expect(error).toBeInstanceOf(FullscreenError);
    const message = (error as Error).message;
    expect(message).toContain('窗口状态 normal');
    expect(message).toContain('1440×812');
    expect(message).toContain('页面 1200×649');
    expect(message).toContain('屏幕 1440×900');
  });
});

describe('shouldRetryWithKiosk', () => {
  it('retries only a full-screen failure, and only in window mode', () => {
    expect(shouldRetryWithKiosk(new FullscreenError('no'), false)).toBe(true);
    expect(shouldRetryWithKiosk(new FullscreenError('no'), true)).toBe(false);
  });

  it('never retries the measured run\'s own timeout', () => {
    expect(shouldRetryWithKiosk(new Error('page.waitForFunction: Timeout 180000ms exceeded.'), false)).toBe(false);
  });
});
