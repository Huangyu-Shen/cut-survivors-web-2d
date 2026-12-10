// npm run stress: builds the stress page, then measures it full screen in the
// installed Chrome. Windows measures both graphics cards, one launch flag each;
// macOS has a single unified graphics tier. Each run leaves a result and a
// screenshot in production/qa/evidence/horde-stress/, named
// <stamp>-<platform>-<card>-<label>.json|png. Keep the machine plugged in.
//
//   npm run stress -- --label=m1
//   npm run stress -- --card=gpu --no-build
//   npm run stress -- --skills --label=m3-skills
//   npm run stress -- --skills --hud --label=h-m1   (with the DOM HUD and damage ranking)
//   npm run stress -- --dry-run

import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

/** The cards measured on Windows: `name` has to appear in the name the browser reports. */
const WINDOWS_CARDS = [
  { name: 'intel', title: '集成显卡（Intel）', flag: '--force_low_power_gpu' },
  { name: 'nvidia', title: '独立显卡（NVIDIA）', flag: '--force_high_performance_gpu' },
];
/** macOS drives one unified graphics tier; no launch flag picks a card. */
const MAC_CARDS = [{ name: 'gpu', title: 'Apple 统一显卡', flag: null }];
export const EVIDENCE = join('production', 'qa', 'evidence', 'horde-stress');
const POWER_PROBLEMS = { battery: '测量时用的是电池供电', unknown: '无法确认测量时是否插着电源' };

/** @typedef {{ name: string, title: string, flag: string | null }} Card */
/** @typedef {{ passed: boolean, valid: boolean, invalid: string[], failures: string[], fps: number, slowShare: number, hitches: number, longestMs: number, gpu: string, canvas: { width: number, height: number } }} Result */
/** @typedef {{ result: Result, shot: Uint8Array, fullscreen: 'cdp' | 'dom' | 'kiosk', chrome?: string }} Measured */

const stamp = time => {
  const two = n => String(n).padStart(2, '0');
  return `${time.getFullYear()}${two(time.getMonth() + 1)}${two(time.getDate())}-${two(time.getHours())}${two(time.getMinutes())}${two(time.getSeconds())}`;
};

/**
 * The graphics tiers measured on this platform: macOS drives one unified tier,
 * Windows measures both cards.
 *
 * @example
 * cardsFor('darwin'); // [{ name: 'gpu', ... }]
 */
export function cardsFor(platform) {
  if (platform === 'darwin') return MAC_CARDS;
  if (platform === 'win32') return WINDOWS_CARDS;
  return [{ name: 'gpu', title: '默认显卡', flag: null }];
}

/**
 * The cards asked for by `--card`, or all of them.
 *
 * @example
 * selectCards(cardsFor('mac'), 'gpu');
 */
export function selectCards(cards, wanted) {
  if (!wanted) return cards;
  const found = cards.filter(card => card.name === wanted);
  if (!found.length) throw new Error(`未知的显卡档：${wanted}；可选：${cards.map(card => card.name).join('、')}`);
  return found;
}

/**
 * Command-line options: `--card=<name>`, `--no-build`, `--dry-run`, `--label=<name>`, `--skills`, `--hud`.
 *
 * @example
 * parseArgs(['--label=m1', '--no-build']); // { label: 'm1', noBuild: true, ... }
 */
export function parseArgs(argv) {
  const options = { card: '', noBuild: false, dryRun: false, label: 'run', skills: false, hud: false };
  for (const arg of argv) {
    if (arg === '--no-build') options.noBuild = true;
    else if (arg === '--dry-run') options.dryRun = true;
    else if (arg === '--skills') options.skills = true;
    else if (arg === '--hud') options.hud = true;
    else if (arg.startsWith('--card=')) options.card = arg.slice('--card='.length);
    else if (arg.startsWith('--label=')) options.label = arg.slice('--label='.length);
    else throw new Error(`不认识的参数：${arg}（可用：--card=、--no-build、--dry-run、--label=、--skills、--hud）`);
  }
  options.label = options.label.replace(/[^\w.-]+/g, '_') || 'run';
  return options;
}

/**
 * The evidence file name for one measured run.
 *
 * @example
 * evidenceName('20261209-120000', 'mac', 'gpu', 'm1', 'json');
 * // '20261209-120000-mac-gpu-m1.json'
 */
export function evidenceName(timeStamp, platform, card, label, extension) {
  return `${timeStamp}-${platform}-${card}-${label}.${extension}`;
}

/**
 * Builds the page and measures every selected card. A card that fails, does not
 * count or breaks makes the whole run fail, and the others are still measured.
 *
 * @param {object} options
 * @param {Date} options.time names the saved files
 * @param {string} [options.platform] the platform word in the evidence names
 * @param {Card[]} [options.cards] the cards to measure
 * @param {string} [options.label] the run label in the evidence names
 * @param {() => string} [options.commit] the short commit hash the page was built from; 'unknown' when it cannot be told
 * @param {() => boolean} options.build true when the page was built
 * @param {() => string} options.power 'plugged', 'battery' or 'unknown'; asked before and after each run
 * @param {(card: Card) => Promise<Measured>} options.measure
 * @param {(name: string, content: string | Uint8Array) => void} options.save writes one evidence file
 * @param {(line: string) => void} options.log
 * @returns {Promise<{ ok: boolean }>}
 */
export async function stressRun({ time, platform = process.platform, cards = cardsFor(platform), label = 'run', commit = () => 'unknown', build, power, measure, save, log }) {
  if (!build()) {
    log('压力页面没有构建成功，具体原因见上面的输出；没有开始测量。');
    return { ok: false };
  }
  let ok = true;
  for (const card of cards) {
    log(`\n正在测${card.title}，大约需要 70 秒……`);
    try {
      const before = power();
      const { result, shot, fullscreen = 'unknown', chrome = 'unknown' } = await measure(card);
      const source = before === 'plugged' ? power() : before;
      const invalid = source === 'plugged' ? result.invalid : [...result.invalid, POWER_PROBLEMS[source] ?? POWER_PROBLEMS.unknown];
      const valid = invalid.length === 0, passed = result.passed && valid;
      const report = { ...result, fullscreen, valid, passed, invalid, power: source, card: card.name, flag: card.flag, platform, label, chrome, commit: commit(), time: time.toISOString() };
      save(evidenceName(stamp(time), platform, card.name, label, 'json'), `${JSON.stringify(report, null, 2)}\n`);
      save(evidenceName(stamp(time), platform, card.name, label, 'png'), shot);
      ok &&= passed;
      log([
        `${card.title}：${passed ? '通过' : valid ? '不通过' : '不算数'}`,
        `  实际显卡：${result.gpu}`,
        `  画面 ${result.canvas.width}×${result.canvas.height}，平均 ${result.fps.toFixed(1)} 帧，慢帧 ${(result.slowShare * 100).toFixed(2)}%，卡顿 ${result.hitches} 次，最长间隔 ${result.longestMs.toFixed(1)} 毫秒`,
        ...(result.effects ? [`  大面积特效 峰值 ${result.effects.peakBig}，平均 ${result.effects.meanBig.toFixed(1)}，超预算 ${result.effects.budgetHits} 次，主角旁平均不透明度 ${result.effects.nearAlphaMean.toFixed(2)}，新建图形 ${result.effects.created}`] : []),
        ...[...invalid, ...result.failures].map(reason => `  原因：${reason}`),
      ].join('\n'));
    } catch (error) {
      ok = false;
      log(`${card.title}：没有测成：${error instanceof Error ? error.message : error}`);
    }
  }
  return { ok };
}

/**
 * Whether the machine is on mains power. macOS asks `pmset -g batt`; Windows
 * asks the .NET power status.
 *
 * @example
 * powerSource('mac'); // 'plugged'
 */
export function powerSource(platform = process.platform, run = spawnSync) {
  if (platform === 'darwin') {
    const answer = run('pmset', ['-g', 'batt'], { encoding: 'utf8' }).stdout ?? '';
    return /AC Power/.test(answer) ? 'plugged' : /Battery Power/.test(answer) ? 'battery' : 'unknown';
  }
  const asked = run('powershell', ['-NoProfile', '-Command',
    'Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.SystemInformation]::PowerStatus.PowerLineStatus',
  ], { encoding: 'utf8' });
  const answer = asked.stdout?.trim();
  return answer === 'Online' ? 'plugged' : answer === 'Offline' ? 'battery' : 'unknown';
}

/** Thrown only while getting the window full screen; only this may be retried as a kiosk run. */
export class FullscreenError extends Error {
  constructor(message) {
    super(message);
    this.name = 'FullscreenError';
  }
}

/** True when a failed run may be retried in a kiosk window; a measurement timeout may not. */
export function shouldRetryWithKiosk(error, kiosk) {
  return !kiosk && error instanceof FullscreenError;
}

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

/** The browser calls full screen acquisition needs, in a form a test can replace. */
export const browserAdapter = page => ({
  bringToFront: () => page.bringToFront(),
  readSize: () => page.evaluate(() => ({ inner: [innerWidth, innerHeight], screen: [screen.width, screen.height] })),
  /** A real click gives the page a user gesture, which requestFullscreen requires. */
  requestDomFullscreen: async () => {
    await page.mouse.click(10, 10);
    await page.evaluate(() => document.documentElement.requestFullscreen());
  },
});

/** Macs can leave Chrome behind another window; activating it makes the full-screen change visible. */
function activateChrome(platform) {
  if (platform !== 'darwin') return;
  spawnSync('osascript', ['-e', 'tell application "Google Chrome" to activate'], { stdio: 'ignore' });
}

/** The window state and both sizes, for an error a person can act on. */
async function fullscreenFailure(cdp, adapter, windowId, fallbackState) {
  let state = fallbackState, window = '';
  try {
    const id = windowId ?? (await cdp.send('Browser.getWindowForTarget')).windowId;
    const { bounds } = await cdp.send('Browser.getWindowBounds', { windowId: id });
    state = bounds.windowState ?? fallbackState;
    window = `${bounds.width}×${bounds.height}`;
  } catch {
    // The window may already be gone; the state we know is still worth reporting.
  }
  const { inner, screen } = await adapter.readSize();
  return new FullscreenError(
    `没能进入全屏：窗口状态 ${state}${window ? `（窗口 ${window}）` : ''}，页面 ${inner[0]}×${inner[1]}，屏幕 ${screen[0]}×${screen[1]}`,
  );
}

/** Polls until the page fills the screen, or the timeout runs out. */
async function settleFullscreen({ adapter, cdp, windowId, requireState, timeoutMs, pollMs, wait }) {
  for (let waited = 0; waited <= timeoutMs; waited += pollMs) {
    const { inner, screen } = await adapter.readSize();
    let stateOk = true;
    if (requireState) {
      try {
        const { bounds } = await cdp.send('Browser.getWindowBounds', { windowId });
        stateOk = bounds.windowState === 'fullscreen';
      } catch {
        stateOk = false;
      }
    }
    if (stateOk && inner[0] === screen[0] && inner[1] === screen[1]) return true;
    await wait(pollMs);
  }
  return false;
}

/**
 * Makes the browser window fill the screen and says which path worked: the
 * devtools window state (cdp), a real click + requestFullscreen (dom), or a
 * browser launched with --kiosk (kiosk). On failure throws a FullscreenError
 * naming the window state and both sizes.
 *
 * @example
 * const fullscreen = await acquireFullscreen({ page, cdp });
 */
export async function acquireFullscreen({
  page, cdp, adapter = browserAdapter(page), kiosk = false,
  timeoutMs = 5000, pollMs = 100, wait = sleep,
}) {
  await adapter.bringToFront();
  let windowId;
  try {
    ({ windowId } = await cdp.send('Browser.getWindowForTarget'));
  } catch {
    windowId = undefined;
  }
  if (kiosk) {
    if (await settleFullscreen({ adapter, timeoutMs, pollMs, wait })) return 'kiosk';
    throw await fullscreenFailure(cdp, adapter, windowId, 'kiosk');
  }
  if (windowId !== undefined) {
    try {
      // A normal window first, so a maximized one can enter the full-screen state.
      await cdp.send('Browser.setWindowBounds', { windowId, bounds: { windowState: 'normal' } });
      await cdp.send('Browser.setWindowBounds', { windowId, bounds: { windowState: 'fullscreen' } });
      if (await settleFullscreen({ adapter, cdp, windowId, requireState: true, timeoutMs, pollMs, wait })) return 'cdp';
    } catch {
      // Fall through to the page's own full-screen request.
    }
  }
  try {
    await adapter.requestDomFullscreen();
  } catch {
    // The error below reports the state either way.
  }
  if (await settleFullscreen({ adapter, timeoutMs, pollMs, wait })) return 'dom';
  throw await fullscreenFailure(cdp, adapter, windowId, 'unknown');
}

/**
 * The short hash of the commit the working tree sits on, so a result can be traced to its code.
 * Asks git (or `run`, in a test); anything that goes wrong reads 'unknown'.
 *
 * @example
 * shortCommit(() => ({ status: 0, stdout: 'abc1234\n' })); // 'abc1234'
 */
export function shortCommit(run = () => spawnSync('git', ['rev-parse', '--short', 'HEAD'], { encoding: 'utf8' })) {
  try {
    const out = run();
    return out.status === 0 && out.stdout.trim() ? out.stdout.trim() : 'unknown';
  } catch {
    return 'unknown';
  }
}

async function measureInChrome(card, skills = false, hud = false) {
  const { chromium } = await import('@playwright/test');
  let fullscreenFailureSeen;
  for (const mode of ['window', 'kiosk']) {
    const kiosk = mode === 'kiosk';
    const args = [...(card.flag ? [card.flag] : []), ...(kiosk ? ['--kiosk'] : [])];
    const browser = await chromium.launch({ channel: 'chrome', headless: false, args, ignoreDefaultArgs: ['--enable-automation', '--window-size'] });
    try {
      const page = await (await browser.newContext({ viewport: null })).newPage();
      const errors = [];
      page.on('pageerror', e => errors.push(e.message));
      const devtools = await page.context().newCDPSession(page);
      // Load the page first: a window-state full screen survives navigation, and a
      // page's own full screen must be requested on the page that will be measured.
      await page.goto(`${pathToFileURL(resolve('dist-stress', 'stress.html')).href}?expect=${card.name === 'gpu' ? '' : card.name}${skills ? '&skills=1' : ''}${hud ? '&hud=1' : ''}`);
      await page.waitForFunction(() => typeof window.game?.press === 'function', null, { timeout: 30000 });
      activateChrome(process.platform);
      const fullscreen = await acquireFullscreen({ page, cdp: devtools, kiosk });
      // Start the measured run only once the window already fills the screen.
      await page.evaluate(() => window.game.press('Enter'));
      await page.waitForFunction(() => window.stressResult, null, { timeout: 180000, polling: 250 });
      const shot = await page.screenshot();
      const result = await page.evaluate(() => window.stressResult);
      if (errors.length) throw new Error(`页面报错：${errors.join('；')}`);
      return { result, shot, fullscreen, chrome: browser.version() };
    } catch (error) {
      // Only a full-screen failure earns the kiosk relaunch; a measured run's own
      // timeout must be reported as the failure it is, not retried.
      if (!shouldRetryWithKiosk(error, kiosk)) throw error;
      fullscreenFailureSeen = error;
    } finally {
      await browser.close();
    }
  }
  throw fullscreenFailureSeen ?? new Error('浏览器没有进入全屏');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.chdir(resolve(dirname(fileURLToPath(import.meta.url)), '..'));
  const options = parseArgs(process.argv.slice(2));
  const platform = process.platform;
  let cards;
  try {
    cards = selectCards(cardsFor(platform), options.card);
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
  if (options.dryRun) {
    console.log([
      `平台：${platform}`,
      `将测量：${cards.map(card => `${card.name}（${card.title}）`).join('、')}`,
      `证据目录：${resolve(EVIDENCE)}`,
      `文件命名：<时间戳>-${platform}-<显卡>-${options.label}.json|png`,
      `卡组：${options.skills ? '默认卡组 + M3 技能负载（火球、回旋刃、断罪、点杀）' : '默认卡组'}`,
      `构建：${options.noBuild ? '跳过（--no-build）' : '执行 npm run build:stress'}`,
    ].join('\n'));
  } else {
    const { ok } = await stressRun({
      time: new Date(),
      platform,
      cards,
      label: options.label,
      commit: shortCommit,
      build: () => options.noBuild || spawnSync('npm run build:stress', { shell: true, stdio: 'inherit' }).status === 0,
      power: () => powerSource(),
      measure: card => measureInChrome(card, options.skills, options.hud),
      save: (name, content) => { mkdirSync(EVIDENCE, { recursive: true }); writeFileSync(join(EVIDENCE, name), content); },
      log: line => console.log(line),
    });
    console.log(ok ? `\n全部显卡档都达标。结果和截图在 ${resolve(EVIDENCE)}` : `\n没有全部达标。已有的结果和截图在 ${resolve(EVIDENCE)}`);
    if (!ok) process.exitCode = 1;
  }
}
