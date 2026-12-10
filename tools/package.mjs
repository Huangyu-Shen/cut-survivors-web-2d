// npm run package: one HTML file to send to friends, in release/, with the
// balance summary and the friend guide beside it. It carries the version, date
// and time on its title screen and in its name. The files are copied only after
// the balance evidence names the exact data/ the tree holds and every check
// passed, and the HTML is the very file the browser checks opened.

import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fingerprintData } from './balance-fingerprint.mjs';

/** The checks and the build, in order, as npm scripts. */
const STEPS = [
  { script: 'typecheck', name: '类型检查' },
  { script: 'test:unit', name: '单元测试' },
  { script: 'build:single', name: '构建单个网页文件' },
  { script: 'build:stress', name: '构建压力页面' },
  { script: 'test:browser', name: '浏览器测试' },
];

/**
 * The title-screen label and file name of a build made at the given local time.
 *
 * @example
 * buildName('0.1.0', new Date(2026, 11, 6, 9, 30));
 * // { label: 'v0.1.0 · 2026-12-06 09:30', file: 'CutSurvivor-v0.1.0-20261206-0930.html' }
 */
export function buildName(version, time) {
  const two = n => String(n).padStart(2, '0');
  const y = time.getFullYear(), m = two(time.getMonth() + 1), d = two(time.getDate());
  const h = two(time.getHours()), min = two(time.getMinutes());
  return { label: `v${version} · ${y}-${m}-${d} ${h}:${min}`, file: `CutSurvivor-v${version}-${y}${m}${d}-${h}${min}.html` };
}

/**
 * Whether the balance summary names the exact data/ the tree holds and says
 * every gate passed. A missing fingerprint, a stale one, and a summary whose
 * conclusion is anything but G1–G8 全部通过 are all refused: a friend build
 * must be the data the balance gates actually measured and passed.
 *
 * @param {object} what
 * @param {string} what.summary the text of production/qa/evidence/balance/summary.md ('' when absent)
 * @param {string} what.fingerprint the current data fingerprint
 * @returns {string | null} null when the evidence matches; otherwise why it does not
 *
 * @example
 * checkBalance({ summary: '数据指纹：`ab…`…结论：G1–G8 全部通过', fingerprint: 'ab…' }); // null
 */
export function checkBalance({ summary, fingerprint }) {
  const found = /数据指纹：`([0-9a-f]{64})`/.exec(summary)?.[1] ?? '';
  if (!found) return '平衡汇总里没有数据指纹，先跑 npm run balance';
  if (found !== fingerprint) return '平衡汇总的指纹与当前 data/ 不一致，先跑 npm run balance';
  if (!summary.includes('结论：G1–G8 全部通过')) return '平衡汇总的结论不是 G1–G8 全部通过，先跑 npm run balance 直到全部通过';
  return null;
}

/** The companion files that must exist before anything lands in release/. */
const COMPANIONS = [join('production', 'qa', 'evidence', 'balance', 'summary.md'), 'FRIEND-GUIDE.md'];

/**
 * Copies the two companion files beside the packaged HTML, sharing its name
 * stem: the balance summary and the friend guide.
 *
 * @example
 * copyExtras(copy, 'release/CutSurvivor-v0.1.0-20260106-0905.html');
 * // copies to …-0905.balance.md and …-0905.说明.md
 */
export function copyExtras(copy, htmlPath) {
  const stem = htmlPath.replace(/\.html$/, '');
  copy(COMPANIONS[0], `${stem}.balance.md`);
  copy(COMPANIONS[1], `${stem}.说明.md`);
}

/**
 * Runs the balance check, then every step with the build label, then copies the
 * built file and its two companions into release/. A stale balance fingerprint,
 * a missing companion file, or the first step that fails ends it, and nothing is
 * copied.
 *
 * @param {object} options
 * @param {string} options.version
 * @param {Date} options.time
 * @param {(script: string, label: string) => boolean} options.run runs an npm script; true when it passed
 * @param {(from: string, to: string) => void} options.copy
 * @param {() => string | null} [options.verifyBalance] null when the balance evidence matches; otherwise why it does not
 * @param {(copy: (from: string, to: string) => void, htmlPath: string) => void} [options.copyExtras]
 * @param {(path: string) => boolean} [options.have] whether a file the copy needs is present
 * @returns {{ ok: true, label: string, path: string } | { ok: false, failed: string }}
 */
export function packageGame({ version, time, run, copy, verifyBalance = () => null, copyExtras = () => {}, have = () => true }) {
  const { label, file } = buildName(version, time);
  const stale = verifyBalance();
  if (stale) return { ok: false, failed: stale };
  const missing = COMPANIONS.filter(path => !have(path));
  if (missing.length) return { ok: false, failed: `出包随附文件缺失：${missing.join('、')}` };
  for (const step of STEPS) {
    if (!run(step.script, label)) return { ok: false, failed: step.name };
  }
  const path = join('release', file);
  copy(join('dist-single', 'index.html'), path);
  copyExtras(copy, path);
  return { ok: true, label, path };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.chdir(resolve(dirname(fileURLToPath(import.meta.url)), '..'));
  const result = packageGame({
    version: JSON.parse(readFileSync('package.json', 'utf8')).version,
    time: new Date(),
    run: (script, label) => spawnSync(`npm run ${script}`, {
      shell: true, stdio: 'inherit', env: { ...process.env, VITE_BUILD_LABEL: label },
    }).status === 0,
    copy: (from, to) => { mkdirSync(dirname(to), { recursive: true }); copyFileSync(from, to); },
    have: existsSync,
    verifyBalance: () => {
      let summary = '';
      try { summary = readFileSync(join('production', 'qa', 'evidence', 'balance', 'summary.md'), 'utf8'); } catch { /* missing below */ }
      return checkBalance({ summary, fingerprint: fingerprintData() });
    },
    copyExtras,
  });
  if (result.ok) console.log(`\n朋友版已生成（${result.label}）：\n${resolve(result.path)}`);
  else if (result.failed.includes('npm run balance')) {
    console.error(`\n没有生成朋友版：${result.failed}。`);
    process.exitCode = 1;
  } else {
    console.error(`\n没有生成朋友版：“${result.failed}”没有通过，具体原因见上面的输出。`);
    process.exitCode = 1;
  }
}
