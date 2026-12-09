// Whether a measured run kept 60 frames a second without stutter, and whether
// it counts at all. Plain functions, so the rules are tested without a browser.

/** The lines a run has to stay within. */
export interface Rules {
  /** Seconds at the start that do not count. */
  warmupSeconds: number;
  /** Seconds measured after the warm-up. */
  seconds: number;
  minFps: number;
  /** A gap between frames longer than this is slow, and at most slowShare of them may be. */
  slowMs: number;
  slowShare: number;
  /** A gap longer than this is a visible hitch, and at most hitches of them may be. */
  hitchMs: number;
  hitches: number;
  longestMs: number;
  /** Renderer name fragments that mean a CPU rasteriser, whose frame rate says nothing about a graphics card. */
  softwareRenderers: readonly string[];
}

/** What the run was drawn with and on. */
export interface Seen {
  /** The card the run is meant to measure, a word its name must hold; empty for any. */
  expect: string;
  gpu: string;
  /** The unmasked WebGL renderer line, so a software rasteriser can be refused. */
  renderer: string;
  canvas: { width: number; height: number };
  /** What the canvas should be: the field fitted to the whole screen, in device pixels. */
  screen: { width: number; height: number };
}

export interface Verdict {
  frames: number;
  seconds: number;
  fps: number;
  slowFrames: number;
  slowShare: number;
  hitches: number;
  longestMs: number;
  /** Counts as a measurement of the card asked for. */
  valid: boolean;
  invalid: string[];
  failures: string[];
  /** Valid and within every line. */
  passed: boolean;
}

/**
 * Judges the gaps between frames, in milliseconds, from the first frame of the run.
 *
 * @example
 * const verdict = judge(gaps, rules, { expect: 'intel', gpu, canvas, screen });
 */
export function judge(gaps: ArrayLike<number>, rules: Rules, seen: Seen): Verdict {
  let time = 0, frames = 0, measured = 0, slow = 0, hitches = 0, longest = 0;
  const from = rules.warmupSeconds * 1000, until = from + rules.seconds * 1000;
  for (let i = 0; i < gaps.length && time < until; i++) {
    const gap = gaps[i]!;
    time += gap;
    if (time <= from) continue;
    frames++; measured += gap;
    if (gap > rules.slowMs) slow++;
    if (gap > rules.hitchMs) hitches++;
    if (gap > longest) longest = gap;
  }
  const seconds = measured / 1000, fps = seconds > 0 ? frames / seconds : 0, slowShare = frames ? slow / frames : 0;
  const invalid: string[] = [], failures: string[] = [];
  if (seen.expect && !seen.gpu.toLowerCase().includes(seen.expect.toLowerCase())) invalid.push(`实际使用的显卡不是要测的 ${seen.expect}：${seen.gpu}`);
  const renderer = `${seen.gpu} ${seen.renderer}`.toLowerCase();
  const software = rules.softwareRenderers.find(name => renderer.includes(name));
  if (software) invalid.push(`这次是软件渲染（${software}），帧率不能当作显卡成绩：${seen.renderer}`);
  const { canvas, screen } = seen;
  if (Math.abs(canvas.width - screen.width) > 2 || Math.abs(canvas.height - screen.height) > 2) {
    invalid.push(`画面是 ${canvas.width}×${canvas.height}，没有铺满全屏的 ${screen.width}×${screen.height}`);
  }
  if (time < until - 1) failures.push(`测量时长不足：只有 ${seconds.toFixed(1)} 秒`);
  if (fps < rules.minFps) failures.push(`平均帧数 ${fps.toFixed(1)}，低于 ${rules.minFps}`);
  if (slowShare > rules.slowShare) failures.push(`慢帧占 ${(slowShare * 100).toFixed(2)}%，超过 ${rules.slowShare * 100}%`);
  if (hitches > rules.hitches) failures.push(`明显卡顿 ${hitches} 次，超过 ${rules.hitches} 次`);
  if (longest > rules.longestMs) failures.push(`最长一次间隔 ${longest.toFixed(1)} 毫秒，超过 ${rules.longestMs} 毫秒`);
  const valid = invalid.length === 0;
  return { frames, seconds, fps, slowFrames: slow, slowShare, hitches, longestMs: longest, valid, invalid, failures, passed: valid && failures.length === 0 };
}
