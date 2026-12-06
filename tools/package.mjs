// npm run package: one HTML file to send to friends, in release/. It carries the
// version, date and time on its title screen and in its name. The file is copied
// only after every check passed, and it is the very file the browser checks opened.

import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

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
 * Runs every step with the build label, then copies the built file into release/.
 * The first step that fails ends it, and nothing is copied.
 *
 * @param {object} options
 * @param {string} options.version
 * @param {Date} options.time
 * @param {(script: string, label: string) => boolean} options.run runs an npm script; true when it passed
 * @param {(from: string, to: string) => void} options.copy
 * @returns {{ ok: true, label: string, path: string } | { ok: false, failed: string }}
 */
export function packageGame({ version, time, run, copy }) {
  const { label, file } = buildName(version, time);
  for (const step of STEPS) {
    if (!run(step.script, label)) return { ok: false, failed: step.name };
  }
  const path = join('release', file);
  copy(join('dist-single', 'index.html'), path);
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
  });
  if (result.ok) console.log(`\n朋友版已生成（${result.label}）：\n${resolve(result.path)}`);
  else {
    console.error(`\n没有生成朋友版：“${result.failed}”没有通过，具体原因见上面的输出。`);
    process.exitCode = 1;
  }
}
