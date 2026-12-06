// npm run stress: builds the stress page, then measures it full screen in the
// installed Chrome, once on each graphics card of this laptop. Each run leaves a
// result and a screenshot in production/qa/evidence/horde-stress/. A launch flag
// picks the card; no system setting is touched. Keep the machine plugged in and
// leave it alone for the three minutes it takes.

import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

/** The cards measured: `name` has to appear in the name the browser reports. */
const CARDS = [
  { name: 'intel', title: '集成显卡（Intel）', flag: '--force_low_power_gpu' },
  { name: 'nvidia', title: '独立显卡（NVIDIA）', flag: '--force_high_performance_gpu' },
];
const EVIDENCE = join('production', 'qa', 'evidence', 'horde-stress');
const POWER_PROBLEMS = { battery: '测量时用的是电池供电', unknown: '无法确认测量时是否插着电源' };

/** @typedef {typeof CARDS[number]} Card */
/** @typedef {{ passed: boolean, valid: boolean, invalid: string[], failures: string[], fps: number, slowShare: number, hitches: number, longestMs: number, gpu: string, canvas: { width: number, height: number } }} Result */
/** @typedef {{ result: Result, shot: Uint8Array }} Measured */

const stamp = time => {
  const two = n => String(n).padStart(2, '0');
  return `${time.getFullYear()}${two(time.getMonth() + 1)}${two(time.getDate())}-${two(time.getHours())}${two(time.getMinutes())}${two(time.getSeconds())}`;
};

/**
 * Builds the page and measures every card. A card that fails, does not count or
 * breaks makes the whole run fail, and the others are still measured.
 *
 * @param {object} options
 * @param {Date} options.time names the saved files
 * @param {() => boolean} options.build true when the page was built
 * @param {() => string} options.power 'plugged', 'battery' or 'unknown'; asked before and after each run
 * @param {(card: Card) => Promise<Measured>} options.measure
 * @param {(name: string, content: string | Uint8Array) => void} options.save writes one evidence file
 * @param {(line: string) => void} options.log
 * @returns {Promise<{ ok: boolean }>}
 */
export async function stressRun({ time, build, power, measure, save, log }) {
  if (!build()) {
    log('压力页面没有构建成功，具体原因见上面的输出；没有开始测量。');
    return { ok: false };
  }
  let ok = true;
  for (const card of CARDS) {
    log(`\n正在测${card.title}，大约需要 70 秒……`);
    try {
      const before = power();
      const { result, shot } = await measure(card);
      const source = before === 'plugged' ? power() : before;
      const invalid = source === 'plugged' ? result.invalid : [...result.invalid, POWER_PROBLEMS[source] ?? POWER_PROBLEMS.unknown];
      const valid = invalid.length === 0, passed = result.passed && valid;
      const report = { ...result, valid, passed, invalid, power: source, card: card.name, flag: card.flag, time: time.toISOString() };
      save(`${stamp(time)}-${card.name}.json`, `${JSON.stringify(report, null, 2)}\n`);
      save(`${stamp(time)}-${card.name}.png`, shot);
      ok &&= passed;
      log([
        `${card.title}：${passed ? '通过' : valid ? '不通过' : '不算数'}`,
        `  实际显卡：${result.gpu}`,
        `  画面 ${result.canvas.width}×${result.canvas.height}，平均 ${result.fps.toFixed(1)} 帧，慢帧 ${(result.slowShare * 100).toFixed(2)}%，卡顿 ${result.hitches} 次，最长间隔 ${result.longestMs.toFixed(1)} 毫秒`,
        ...[...invalid, ...result.failures].map(reason => `  原因：${reason}`),
      ].join('\n'));
    } catch (error) {
      ok = false;
      log(`${card.title}：没有测成：${error instanceof Error ? error.message : error}`);
    }
  }
  return { ok };
}

function powerSource() {
  const asked = spawnSync('powershell', ['-NoProfile', '-Command',
    'Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.SystemInformation]::PowerStatus.PowerLineStatus',
  ], { encoding: 'utf8' });
  const answer = asked.stdout?.trim();
  return answer === 'Online' ? 'plugged' : answer === 'Offline' ? 'battery' : 'unknown';
}

async function measureInChrome(card) {
  const { chromium } = await import('@playwright/test');
  const browser = await chromium.launch({ channel: 'chrome', headless: false, args: [card.flag], ignoreDefaultArgs: ['--enable-automation'] });
  try {
    const page = await (await browser.newContext({ viewport: null })).newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    const devtools = await page.context().newCDPSession(page);
    const { windowId } = await devtools.send('Browser.getWindowForTarget');
    await devtools.send('Browser.setWindowBounds', { windowId, bounds: { windowState: 'fullscreen' } });
    await page.waitForFunction(() => innerWidth === screen.width && innerHeight === screen.height, null, { timeout: 10000 });
    await page.bringToFront();
    await page.goto(`${pathToFileURL(resolve('dist-stress', 'stress.html')).href}?run=1&expect=${card.name}`);
    await page.waitForFunction(() => window.stressResult, null, { timeout: 180000, polling: 250 });
    const shot = await page.screenshot();
    const result = await page.evaluate(() => window.stressResult);
    if (errors.length) throw new Error(`页面报错：${errors.join('；')}`);
    return { result, shot };
  } finally {
    await browser.close();
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.chdir(resolve(dirname(fileURLToPath(import.meta.url)), '..'));
  const { ok } = await stressRun({
    time: new Date(),
    build: () => spawnSync('npm run build:stress', { shell: true, stdio: 'inherit' }).status === 0,
    power: powerSource,
    measure: measureInChrome,
    save: (name, content) => { mkdirSync(EVIDENCE, { recursive: true }); writeFileSync(join(EVIDENCE, name), content); },
    log: line => console.log(line),
  });
  console.log(ok ? `\n两块显卡都达标。结果和截图在 ${resolve(EVIDENCE)}` : `\n没有全部达标。已有的结果和截图在 ${resolve(EVIDENCE)}`);
  if (!ok) process.exitCode = 1;
}
